import { Context, Effect, Fiber } from "effect"
import { createUpdateRuntime } from "live-module-updates"
import type { InvocationOutcome, UpdateRuntime, UpdateRuntimeOptions } from "live-module-updates"
import { CallFailed } from "../../plugin-instance/contracts/errors.ts"
import type { Cause, Invocation, PluginInstance } from "../../plugin-instance/contracts/instance-factory.ts"
import type { InstanceOwner } from "./instance-owner.ts"

type Args = [contribution: string, invocation: Invocation, cause: Cause, signal: AbortSignal]
type Options = UpdateRuntimeOptions<Args, unknown>

const grace = "5 seconds"
const unsupported = "updates-not-supported"
const cancelled = () => new CallFailed({ code: "cancelled", retry: "later" })

/** The answer of one call: the plugin's, or `cancelled` once its signal fired, at the latest 5 seconds later. */
function entry(instance: PluginInstance, context: Context.Context<never>, abandoned: Set<unknown>) {
  return async (_: unknown, ...[contribution, invocation, cause, signal]: Args): Promise<unknown> => {
    const work = (async () => await instance.invoke(contribution, invocation, cause, signal))()
    const left = Promise.withResolvers<"left">()
    let timer: Fiber.Fiber<void> | undefined
    const wait = Effect.sleep(grace).pipe(Effect.andThen(Effect.sync(() => left.resolve("left"))))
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

const answer = (outcome: InvocationOutcome<unknown>): Effect.Effect<unknown, CallFailed> => {
  if (outcome.status === "returned") {
    return Effect.succeed(outcome.value)
  }
  if (outcome.status === "failed") {
    const { cause } = outcome
    return Effect.fail(cause instanceof CallFailed ? cause : new CallFailed({ code: "failed", retry: "never" }))
  }
  return Effect.fail(
    outcome.reason === "work-capacity"
      ? new CallFailed({ code: "limited", retry: "later" })
      : new CallFailed({ code: "unavailable", retry: "never" }),
  )
}

/** Every call has its own signal, linked to the signal of the plugin. */
function call(runtime: UpdateRuntime<Args, unknown>, args: readonly [string, Invocation, Cause], plugin: AbortSignal) {
  return Effect.suspend(() => {
    const controller = new AbortController()
    const abort = (): void => controller.abort()
    if (plugin.aborted) {
      abort()
    } else {
      plugin.addEventListener("abort", abort, { once: true })
    }
    const outcome = runtime.invoke(...args, controller.signal).finally(() => plugin.removeEventListener("abort", abort))
    return Effect.promise(() => outcome).pipe(
      Effect.onInterrupt(() => Effect.sync(abort)),
      Effect.flatMap(answer),
    )
  })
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
  readonly abandoned: Set<unknown>
}) {
  const { domainId, digest, instance, owner, context, abandoned } = options
  const runtime = createUpdateRuntime<Args, unknown>({
    ...fixedPorts(domainId, digest),
    preparation: {
      // Required by the library, not called before updates exist.
      open: () => {
        const next = options.openOwner()
        return { prepare: async () => ({ invoke: entry(await next.prepare(), context, abandoned) }), close: next.close }
      },
    },
    initial: {
      candidate: {
        generationId: digest,
        closureId: digest,
        contract: { id: "extension-foundation/plugin", revision: "1" },
        profile: "cooperative-operation-v1",
      },
      invoke: entry(instance, context, abandoned),
      release: owner.close,
    },
    limits: { maxAttempts: 16, maxCandidates: 1, maxRetainedPredecessors: 1, maxActiveWork: 1000 },
  })
  return Object.freeze({
    call: (contribution: string, invocation: Invocation, cause: Cause, plugin: AbortSignal) =>
      call(runtime, [contribution, invocation, cause], plugin),
    close: () => runtime.close(),
  })
}
