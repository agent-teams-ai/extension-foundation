import { Cause, Context, Effect, Exit, Fiber, Scope } from "effect"
import { StartFailed } from "../../plugin-instance/contracts/errors.ts"
import type { PluginInstance } from "../../plugin-instance/contracts/instance-factory.ts"
import type { CleanupReport } from "../contracts/running.ts"

export interface InstanceOwner {
  readonly prepare: () => Promise<PluginInstance>
  readonly close: () => Promise<CleanupReport>
}

const debtsOf = (cause: Cause.Cause<never>): readonly unknown[] =>
  cause.reasons.map((reason) =>
    Object.freeze({ kind: "cleanup-failed", cause: Cause.isInterruptReason(reason) ? "interrupted" : Cause.squash(Cause.fromReasons([reason])) }),
  )

const stopped = (): StartFailed => new StartFailed({ reason: "stopped" })

/** One Scope with one build in it. Nothing is acquired before `prepare`. */
export function openInstanceOwner(
  build: Effect.Effect<PluginInstance, StartFailed, Scope.Scope>,
  context: Context.Context<never>,
): InstanceOwner {
  const scope = Scope.makeUnsafe()
  const run = Effect.runPromiseExitWith(context)
  let prepared = false
  let building: Fiber.Fiber<PluginInstance, StartFailed> | undefined
  let closing: Promise<CleanupReport> | undefined

  const prepare = async (): Promise<PluginInstance> => {
    if (prepared) {
      throw new TypeError("an instance owner is prepared once")
    }
    prepared = true
    if (closing !== undefined) {
      throw stopped()
    }
    building = Effect.runForkWith(context)(Effect.provideService(build, Scope.Scope, scope))
    const joined = await run(Fiber.await(building))
    if (Exit.isFailure(joined)) {
      throw Cause.squash(joined.cause)
    }
    if (Exit.isSuccess(joined.value)) {
      return joined.value.value
    }
    throw closing === undefined ? Cause.squash(joined.value.cause) : stopped()
  }
  const cleanup = async (): Promise<CleanupReport> => {
    if (building !== undefined) {
      await run(Fiber.interrupt(building))
    }
    const exit = await run(Scope.close(scope, Exit.void))
    const debts = Exit.isSuccess(exit) ? [] : debtsOf(exit.cause)
    return Object.freeze({ complete: debts.length === 0, settled: true, debts: Object.freeze(debts) })
  }
  const close = (): Promise<CleanupReport> => {
    if (closing === undefined) {
      // Assigned before the cleanup starts: a finalizer that closes again gets the same report.
      const done = Promise.withResolvers<CleanupReport>()
      closing = done.promise
      cleanup().then(done.resolve, done.reject)
    }
    return closing
  }
  return Object.freeze({ prepare, close })
}
