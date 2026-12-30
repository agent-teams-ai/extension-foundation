import { Context, Effect, Option } from "effect"
import { createUpdateRuntime, type CloseSnapshot, type UpdateRuntime } from "live-module-updates"
import type { InstanceOwner, OpenRuntime, PluginRuntime, Failures, Build } from "../application/ports/instance.ts"
import type { SelectionStore } from "../application/ports/selection-store.ts"
import { selectionAuthority, type SelectionAuthority } from "./authority.ts"
import { invocationGate, type InvocationGate } from "./gate.ts"
import { captureInvocation, generationEntry, invokeDirect } from "./invocation.ts"
import type { Args, InvocationOwner } from "./invocation.ts"
import { switchOperations } from "./switch-operations.ts"
import { updateCustody, type UpdateCustody } from "./update-custody.ts"
import type { RootLease } from "../application/ports/invocation.ts"

type Options = OpenRuntime & {
  readonly installations: SelectionStore
  readonly openOwner: (build: Build) => InstanceOwner
  readonly context: Context.Context<never>
  readonly failures: Failures
}

interface NativeState {
  readonly initial: ReturnType<typeof generationEntry>
  readonly authority: SelectionAuthority
  readonly owner: InvocationOwner
  readonly controllers: Map<string, AbortController>
  readonly registrations: Map<string, string>
  readonly candidates: Map<string, { readonly build: Build; readonly activate: () => void }>
}

function nativeRuntime(options: Options, state: NativeState) {
  const { domainId, value } = options
  const { authority, owner, controllers, registrations, candidates, initial } = state
  return createUpdateRuntime<Args, unknown>({
    domainId,
    authority: authority.authority,
    compatibility: { check: () => ({ status: "compatible" }) },
    initial: {
      candidate: { generationId: value.generationId, closureId: value.digest, contract: { id: "extension-foundation/plugin", revision: "1" }, profile: "cooperative-operation-v1" },
      invoke: initial.invoke,
      release: () => { controllers.get(value.generationId)?.abort(); return options.owner.close() },
    },
    preparation: { open: ({ request }) => {
      const candidate = candidates.get(request.attemptId)
      if (candidate === undefined) {throw new TypeError("Candidate has no reserved build")}
      const next = options.openOwner(candidate.build)
      const controller = new AbortController()
      controllers.set(request.candidate.generationId, controller)
      return {
        prepare: async () => {
          const entry = generationEntry(await next.prepare(), owner)
          registrations.set(request.candidate.generationId, entry.executionId)
          return { invoke: entry.invoke }
        },
        close: () => { controller.abort(); return next.close() },
      }
    } },
    limits: { maxAttempts: 1000, maxCandidates: 1, maxRetainedPredecessors: 4, maxActiveWork: 1000 },
  })
}

const closeReport = (snapshot: CloseSnapshot) => {
  const debts = snapshot.snapshot.generations.flatMap(generation => {
    const latest = generation.cleanup.latest
    return latest.status === "settled" ? latest.report.debts : []
  })
  return { complete: snapshot.complete, settled: true,
    debts: snapshot.complete ? [] : debts.length > 0 ? debts : [{ kind: "runtime-cleanup", snapshot: snapshot.snapshot }] }
}

function runtimeLifetime(runtime: UpdateRuntime<Args, unknown>, gate: InvocationGate,
  controllers: ReadonlyMap<string, AbortController>, host: { readonly context: Context.Context<never>; readonly custody: UpdateCustody; readonly holds: () => readonly { readonly operation: string; readonly phase: string }[] }) {
  const { context, custody } = host
  let closing: Promise<import("../application/ports/instance.ts").CleanupReport> | undefined
  let retired: Promise<import("../application/ports/instance.ts").CleanupReport> | undefined
  const close = () => {
    if (closing !== undefined) {return closing}
    custody.close()
    gate.stop()
    for (const controller of controllers.values()) {controller.abort()}
    const native = runtime.close()
    retired = Promise.all([native, custody.drained()]).then(([snapshot]) => {
      const report = closeReport(snapshot)
      const held = host.holds()
      return { ...report, complete: report.complete && held.length === 0, debts: [...report.debts, ...held] }
    })
    closing = Effect.runPromiseWith(context)(Effect.promise(() => retired!).pipe(Effect.timeoutOption("5 seconds"), Effect.map(result => {
      if (Option.isNone(result)) {return { complete: false, settled: false, debts: [
        { kind: "runtime-still-owned", snapshot: runtime.inspect() }, ...custody.snapshot(), ...host.holds()] }}
      return result.value
    })))
    return closing
  }
  return { close, retired: () => {
    if (retired === undefined) {throw new TypeError("Retirement has not started")}
    return retired
  } }
}

/** One native LMU runtime owns all generations. EF supplies only its canonical selection and scopes. */
export function openRuntime(options: Options): PluginRuntime {
  const { domainId, value, context, failures, abandoned } = options
  const installationId = value.installationId
  const authority = selectionAuthority({ domainId, initial: value, installations: options.installations, context })
  const gate = invocationGate()
  const owner = { context, failures, abandoned, entered: gate.entered }
  const initial = generationEntry(options.instance, owner)
  const controllers = new Map([[value.generationId, new AbortController()]])
  const registrations = new Map([[value.generationId, initial.executionId]])
  const candidates = new Map<string, { readonly build: Build; readonly activate: () => void }>()
  const runtime = nativeRuntime(options, { authority, owner, controllers, registrations, candidates, initial })
  const selectedId = () => authority.authority.read().head.generationId
  const matches = (selected: typeof value) => authority.matches(selected)
  // The original native acquisition owns admission before its first canonical lookup.
  // A copying hold may end after a bounded pending report, while that lookup is still in flight.
  const current = (generationId: string) => !gate.blocked() && !authority.blocked() && !switches.admissionHeld() && selectedId() === generationId
  const capture = (deadline: number, lifetime?: RootLease) => {
    const nested = lifetime === undefined ? undefined : gate.continuation(lifetime.identity)
    const generationId = nested?.generationId ?? selectedId()
    const controller = controllers.get(generationId)
    const admitted = (generation: string) => nested === undefined ? current(generation)
      : controller?.signal.aborted !== true && generation === nested.generationId
    return controller === undefined || !admitted(generationId) ? undefined
      : captureInvocation({ installationId, runtime: nested ?? runtime, owner, deadline, plugin: controller.signal, current: admitted,
        ...(nested === undefined || lifetime === undefined ? {} : { lifetime }) })
  }
  const custody = updateCustody()
  const switches = switchOperations({ runtime, authority, context, candidates, custody })
  const lifetime = runtimeLifetime(runtime, gate, controllers, { context, custody, holds: switches.holds })
  return {
    capture,
    prepareWait: (deadline: number) => {
      const generationId = selectedId()
      if (!controllers.has(generationId)) {return undefined}
      return { current: () => current(generationId), wait: gate.wait({}, deadline) }
    },
    observe: () => {
      const generationId = selectedId()
      const executionId = registrations.get(generationId)
      return executionId === undefined ? undefined : { executionId, current: () => current(generationId) }
    },
    matches, hold: gate.hold,
    update: switches.update, inspect: switches.inspect, reconcile: switches.reconcile,
    call: (contribution, invocation, cause, admission) => Effect.gen(function* () {
      if (!(yield* gate.wait(admission.lifetime.identity, cause.deadline)) || !admission.admitted()) {return yield* failures.call("unavailable", "later")}
      const nested = gate.continuation(admission.lifetime.identity)
      const controller = controllers.get(nested?.generationId ?? selectedId())
      if (controller === undefined || (nested === undefined && !current(selectedId()))) {return yield* failures.call("unavailable", "later")}
      return yield* invokeDirect(owner, nested ?? runtime, controller.signal,
        { contribution, invocation, admission: { cause, admitted: admission.admitted, lifetime: admission.lifetime } })
    }),
    ...lifetime,
  }
}
