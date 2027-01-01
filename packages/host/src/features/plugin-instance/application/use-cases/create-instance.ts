import { attempt, CallError } from "@extension-foundation/core"
import type { Json, Manifest, ManifestContribution, NeedUse } from "@extension-foundation/core"
import { createContext } from "@extension-foundation/core/run"
import type { RunPorts } from "@extension-foundation/core/run"
import { Cause as EffectCause, Exit } from "effect"
import type { Effect } from "effect"
import { answersReadOnly, usesOf } from "../../domain/answering.ts"
import { mayCall, outerInputOf } from "../../domain/bound-use.ts"
import type * as Port from "../ports/instance.ts"
import { fileLoader } from "./load-file.ts"
import type { Handler } from "./load-file.ts"
import { loadSettings } from "./load-settings.ts"

export interface InstanceSources {
  readonly installation: Port.Installation
  readonly manifest: Manifest
  readonly ports: Port.Ports
  readonly files: Port.Files
  readonly run: Port.Run
  readonly failures: Port.Failures
}
/** One call of one contribution. */
interface Call {
  readonly sources: InstanceSources
  readonly uses: readonly NeedUse[]
  /** The contribution that runs. */
  readonly caller: Port.Caller
  readonly cause: Port.Cause
  readonly lifetime: Port.RootLease
  readonly installationId: string
  readonly signal: AbortSignal
  readonly settings: Port.Settings | undefined
  /** True for the answer to a read-only operation: it writes no state. */
  readonly readOnly: boolean
  readonly authority?: () => boolean
  /** A copy of the input of the operation this run serves, never what the plugin holds. */
  readonly outer: unknown
  /** False once `run` has finished or the signal has fired: no call or write starts after that. */
  readonly live: () => boolean
}

const writeAttempts = 16
const unavailable = (): CallError => new CallError("unavailable", "never")
const broken = (retry: "never" | "later" = "never"): CallError => new CallError("failed", retry)
const requireLive = (call: Call): void => {
  if (!call.live() || call.authority?.() === false) {
    throw unavailable()
  }
}

function deepFreeze<T>(value: T): T {
  if (typeof value === "object" && value !== null && !Object.isFrozen(value)) {
    Object.values(value).forEach(deepFreeze)
    Object.freeze(value)
  }
  return value
}

/** The refusal of a port as plugin code sees it. */
function toPlugin(failures: Port.Failures, error: unknown): CallError {
  return failures.isCall(error) ? new CallError(error.code, error.retry, error.detail) : broken()
}

/** The answer of a port, as plugin code sees it. */
async function fromPort<A>(call: Call, effect: Effect.Effect<A, Port.CallFailure>): Promise<A> {
  const exit = await call.sources.run(effect, call.signal)
  if (Exit.isSuccess(exit)) {
    return structuredClone(exit.value)
  }
  if (EffectCause.hasInterruptsOnly(exit.cause)) {
    throw new CallError("cancelled", "later")
  }
  throw toPlugin(call.sources.failures, EffectCause.squash(exit.cause))
}

async function callOut(call: Call, target: string, input: Json): Promise<Json> {
  const { sources, cause } = call
  requireLive(call)
  // What is checked is what is sent.
  const sent = structuredClone(input)
  if (!mayCall(call.uses, { target, input: sent }, call.outer, call.settings)) {
    throw new CallError("denied", "never", { reason: "not-bound", target })
  }
  const deeper = { ...cause, depth: cause.depth + 1 }
  return await fromPort(call, sources.ports.call(call.caller, target, sent, {
    cause: deeper, lifetime: call.lifetime, installationId: call.installationId,
    ...(call.authority === undefined ? {} : { authority: call.authority }),
  }))
}

/** The first two segments of a state ID name the plugin that owns it. */
function stateOf(call: Call, id: string, itemKey: Json | undefined) {
  const { key } = call.sources.installation
  const plugin = id.split("/").slice(0, 2).join("/")
  const ref: Port.StateRef = {
    key: { area: key.area, plugin },
    state: id,
    subject: call.cause.subject,
    ...(itemKey === undefined ? {} : { itemKey }),
  }
  return { own: plugin === key.plugin, ref }
}

function writable(call: Call, id: string, itemKey: Json | undefined): Port.StateRef {
  if (call.readOnly) {
    throw new CallError("denied", "never", { reason: "read-only" })
  }
  const { own, ref } = stateOf(call, id, itemKey)
  if (!own) {
    throw unavailable()
  }
  return ref
}

async function stored(call: Call, ref: Port.StateRef): Promise<Port.StateValue> {
  const exit = await call.sources.run(call.sources.ports.states.read(ref))
  if (Exit.isSuccess(exit)) {
    return exit.value
  }
  throw broken()
}

/** `undefined` if the revision changed meanwhile. */
async function store(call: Call, ref: Port.StateRef, value: Json, expected?: number): Promise<true | undefined> {
  requireLive(call)
  const change = { value, activity: call.cause.activity, ...(expected === undefined ? {} : { expected }) }
  const exit = await call.sources.run(call.sources.ports.states.write(ref, change))
  if (Exit.isSuccess(exit)) {
    return true
  }
  if (expected !== undefined && call.sources.failures.isRevisionChanged(EffectCause.squash(exit.cause))) {
    return undefined
  }
  throw broken()
}

function contextPorts(call: Call): RunPorts {
  // Neither a limit nor a binding by `on` has a meaning for state yet: such a use opens none.
  const open = call.uses.filter((use) => use.only === undefined && (use.on === undefined || use.on === "every"))
  const declared = new Set(open.map((use) => use.id))
  return {
    call: (target, input) => callOut(call, target, input),
    state: {
      read: async (id, key) => {
        const { own, ref } = stateOf(call, id, key)
        if (!own && !declared.has(id)) {
          throw unavailable()
        }
        if (own) {
          return structuredClone((await stored(call, ref)).value)
        }
        // Another plugin's state: the Host decides whether this contribution may read it.
        requireLive(call)
        return await fromPort(call, call.sources.ports.readForeign(call.caller, id, key, call.cause))
      },
      write: async (id, key, value) => {
        await store(call, writable(call, id, key), structuredClone(value))
      },
      update: async (id, key, next) => {
        const ref = writable(call, id, key)
        for (let tried = 0; tried < writeAttempts; tried += 1) {
          const current = await stored(call, ref)
          const value = structuredClone(next(structuredClone(current.value)))
          if (await store(call, ref, value, current.revision)) {
            return structuredClone(value)
          }
        }
        throw broken("later")
      },
    },
  }
}

const retryOf = (error: unknown): Port.CallFailure["retry"] => {
  const retry = typeof error === "object" && error !== null && "retry" in error ? error.retry : undefined
  return retry === "after-grant" || retry === "later" ? retry : "never"
}

/** A refusal keeps its code; any other error of plugin code is `failed`, without its text. */
async function fromPlugin(failures: Port.Failures, error: unknown): Promise<Port.CallFailure> {
  const failed = (): Port.CallFailure => failures.call("failed", "never")
  return await attempt(Promise.reject(error)).then(
    (refusal) => (refusal.ok ? failed() : failures.call(refusal.code, retryOf(error), refusal.detail)),
    failed,
  )
}

function nextOf(call: Call, next: Port.Invocation["next"]) {
  const forward = async (input: Json): Promise<Json> => {
    requireLive(call)
    if (next === undefined) {
      throw unavailable()
    }
    // A wrapper waiting for `next` must not outlive its call.
    let cancel!: () => void
    const cancelled = new Promise<never>((_resolve, reject) => {
      cancel = (): void => {
        reject(new CallError("cancelled", "later"))
      }
      call.signal.addEventListener("abort", cancel, { once: true })
    })
    const answered = async (): Promise<Json> => {
      try {
        return structuredClone(await next(structuredClone(input)))
      } catch (error) {
        throw toPlugin(call.sources.failures, error)
      }
    }
    try {
      return await Promise.race([answered(), cancelled])
    } finally {
      call.signal.removeEventListener("abort", cancel)
    }
  }
  // As with `ctx`: a `next` nobody awaits must not end the process.
  return (input: Json): Promise<Json> => {
    const answer = forward(input)
    answer.catch(() => {})
    return answer
  }
}

const callable = (entry: ManifestContribution): boolean =>
  entry.action === "add" ? entry.target === "host/schedule" : entry.action !== "change"

function argumentsOf(call: Call, entry: ManifestContribution, invocation: Port.Invocation, ctx: object): unknown[] {
  if (entry.action === "add") {
    return [ctx]
  }
  const input = deepFreeze(structuredClone(invocation.input))
  return entry.action === "wrap" ? [input, nextOf(call, invocation.next), ctx] : [input, ctx]
}

/**
 * The runs of one call. When `run` has ended, what still cancels is interrupted, and the call lasts until all have
 * settled: a write in flight keeps its plugin from a clean stop.
 */
function trackedRun(run: Port.Run, signal: AbortSignal) {
  // One controller per call, not `AbortSignal.any`: nothing stays registered on a longer lived signal.
  const own = new AbortController()
  const abort = (): void => { own.abort() }
  signal.addEventListener("abort", abort, { once: true })
  if (signal.aborted) {
    abort()
  }
  const pending = new Set<Promise<unknown>>()
  const tracked: Port.Run = (effect, given) => {
    const work = run(effect, given === undefined ? undefined : own.signal)
    pending.add(work)
    void work.then(() => pending.delete(work))
    return work
  }
  const settle = async (): Promise<void> => {
    abort()
    signal.removeEventListener("abort", abort)
    await Promise.allSettled(pending)
  }
  return { run: tracked, settle }
}

async function runIn(call: Omit<Call, "live" | "outer">, entry: ManifestContribution, invocation: Port.Invocation, run: Handler) {
  const { sources, uses, signal } = call
  let ended = false
  const outer = outerInputOf(entry.action, structuredClone(invocation.input))
  const { run: tracked, settle } = trackedRun(sources.run, signal)
  const live: Call = { ...call, sources: { ...sources, run: tracked }, outer, live: () => !ended && !signal.aborted }
  try {
    const given = call.settings === undefined ? {} : { settings: call.settings }
    const { ctx, close } = createContext({ uses, ports: contextPorts(live), signal, ...given })
    // The signal may have fired while the file was loading: the code is not started then.
    requireLive(live)
    signal.addEventListener("abort", close, { once: true })
    try {
      const output = await run(...argumentsOf(live, entry, invocation, ctx))
      return structuredClone(output)
    } finally {
      ended = true
      await settle()
      signal.removeEventListener("abort", close)
      close()
    }
  } catch (error) {
    throw await fromPlugin(sources.failures, error)
  }
}

export function createInstance(sources: InstanceSources): Port.PluginInstance {
  const key = Object.freeze({ ...sources.installation.key, installationId: sources.installation.installationId })
  const load = fileLoader(sources)
  return Object.freeze({
    invoke: async (id: string, invocation: Port.InstanceInvocation, cause: Port.Cause, signal: AbortSignal) => {
      let lifetime: Port.RootLease
      try {
        if (signal.aborted || typeof key.installationId !== "string" || key.installationId.length === 0) {throw unavailable()}
        lifetime = invocation.lifetime.retain()
      } catch { throw sources.failures.call("unavailable", "never") }
      try {
        const entry = sources.manifest.contributes.find((known) => known.id === id)
        if (entry?.file === undefined || !callable(entry)) {
          throw sources.failures.call("unavailable", "never")
        }
        const run = await load(entry.file).catch(() => {
          throw sources.failures.call("failed", "never")
        })
        const uses = usesOf(sources.manifest, entry)
        const { manifest } = sources
        const caller = { plugin: key.plugin, version: manifest.version, contribution: entry.id }
        const settings = await loadSettings(sources, uses, { key, subject: cause.subject }, signal)
        const readOnly = answersReadOnly(manifest, entry, invocation.readOnly)
        return await runIn({ sources, uses, caller, cause, signal, settings, readOnly, lifetime, installationId: key.installationId,
          ...(invocation.authority === undefined ? {} : { authority: invocation.authority }) }, entry, invocation, run)
      } finally { lifetime.release() }
    },
  })
}
