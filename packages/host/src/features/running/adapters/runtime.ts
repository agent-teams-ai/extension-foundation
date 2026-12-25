import { Context, Effect, Fiber } from "effect"
import { createUpdateRuntime } from "live-module-updates"
import type { InvocationOutcome, UpdateRuntime, UpdateRuntimeOptions } from "live-module-updates"
import type { Cause, CallFailure, Failures, InstanceOwner, Invocation, PluginInstance } from "../application/ports/instance.ts"

type Args = [contribution: string, invocation: Invocation, cause: Cause, signal: AbortSignal]
type Options = UpdateRuntimeOptions<Args, unknown>

const grace = "5 seconds"
const unsupported = "updates-not-supported"

/** The answer of one call: the plugin's, or `cancelled` once its signal fired, at the latest 5 seconds later. */
interface Custody {
  readonly context: Context.Context<never>
  readonly failures: Failures
  readonly abandoned: Set<unknown>
}

function entry(instance: PluginInstance, { context, failures, abandoned }: Custody) {
  const cancelled = () => failures.call("cancelled", "later")
  return async (_: unknown, ...[contribution, invocation, cause, signal]: Args): Promise<unknown> => {
    const work = (async () => await instance.invoke(contribution, invocation, cause, signal))()
    const left = Promise.withResolvers<"left">()
    let timer: Fiber.Fiber<void> | undefined
    const wait = Effect.sleep(grace).pipe(Effect.andThen(Effect.sync(() => {
      left.resolve("left")
    })))
    const aborted = (): void => {
      timer = Effect.runForkWith(context)(wait)
    }
    if (signal.aborted) {
      aborted()
    } else {
      signal.addEventListener("abort", aborted, { once: true })
    }
    const settled = work.then(
      () => "settled" as const,
      () => "settled" as const,
    )
    const first = await Promise.race([settled, left.promise])
    signal.removeEventListener("abort", aborted)
    if (first === "left") {
      const debt = Object.freeze({ kind: "call-still-running", contribution })
      abandoned.add(debt)
      void settled.then(() => abandoned.delete(debt))
      throw cancelled()
    }
    if (timer !== undefined) {
      Effect.runForkWith(context)(Fiber.interrupt(timer))
    }
    if (signal.aborted) {
      throw cancelled()
    }
    return await work
  }
}

const answer = (failures: Failures, outcome: InvocationOutcome<unknown>): Effect.Effect<unknown, CallFailure> => {
  if (outcome.status === "returned") {
    return Effect.succeed(outcome.value)
  }
  if (outcome.status === "failed") {
    const { cause } = outcome
    return Effect.fail(failures.isCall(cause) ? cause : failures.call("failed", "never"))
  }
  return Effect.fail(
    outcome.reason === "work-capacity"
      ? failures.call("limited", "later")
      : failures.call("unavailable", "never"),
  )
}

/** Every call has its own signal, linked to the signal of the plugin. */
function call(
  runtime: UpdateRuntime<Args, unknown>,
  failures: Failures,
  args: readonly [string, Invocation, Cause],
  plugin: AbortSignal,
) {
  return Effect.promise((caller) => {
    // Not `AbortSignal.any`: it keeps every call registered on the signal of the plugin until the plugin stops.
    const controller = new AbortController()
    const abort = (): void => {
      controller.abort()
    }
    const sources = [caller, plugin]
    for (const source of sources) {
      source.addEventListener("abort", abort, { once: true })
    }
    if (sources.some((source) => source.aborted)) {
      abort()
    }
    return runtime.invoke(...args, controller.signal).finally(() => {
      for (const source of sources) {
        source.removeEventListener("abort", abort)
      }
    })
  }).pipe(Effect.flatMap((result) => answer(failures, result)))
}

/** Until updates exist there is one generation, named by the digest; every change of it is refused. */
function fixedPorts(domainId: string, digest: string): Pick<Options, "domainId" | "authority" | "compatibility"> {
  const head = Object.freeze({ generationId: digest, revision: "1" })
  return {
    domainId,
    authority: {
      read: () => ({ domainId, head, basis: "installed" }),
      publish: (request) => ({ status: "refused", request, reason: unsupported }),
      lookup: () => ({ status: "unknown" }),
    },
    compatibility: { check: () => ({ status: "refused", reason: unsupported }) },
  }
}

/** One runtime per plugin and start. Throws before it takes ownership of the instance. */
export function openRuntime(options: {
  readonly domainId: string
  readonly digest: string
  readonly instance: PluginInstance
  readonly owner: InstanceOwner
  readonly openOwner: () => InstanceOwner
  readonly context: Context.Context<never>
  readonly failures: Failures
  readonly abandoned: Set<unknown>
}) {
  const { domainId, digest, instance, owner, context, failures, abandoned } = options
  const custody = { context, failures, abandoned }
  const runtime = createUpdateRuntime<Args, unknown>({
    ...fixedPorts(domainId, digest),
    preparation: {
      // Required by the library, not called before updates exist.
      open: () => {
        const next = options.openOwner()
        return { prepare: async () => ({ invoke: entry(await next.prepare(), custody) }), close: next.close }
      },
    },
    initial: {
      candidate: {
        generationId: digest,
        closureId: digest,
        contract: { id: "extension-foundation/plugin", revision: "1" },
        profile: "cooperative-operation-v1",
      },
      invoke: entry(instance, custody),
      release: owner.close,
    },
    limits: { maxAttempts: 16, maxCandidates: 1, maxRetainedPredecessors: 1, maxActiveWork: 1000 },
  })
  return Object.freeze({
    call: (contribution: string, invocation: Invocation, cause: Cause, plugin: AbortSignal) =>
      call(runtime, failures, [contribution, invocation, cause], plugin),
    close: () => runtime.close(),
  })
}
