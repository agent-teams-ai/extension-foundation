import { Cause, Context, Effect, Exit, Fiber, Scope } from "effect"
import type { Build, CleanupReport, Failures, InstanceOwner, PluginInstance, StartFailure } from "../application/ports/instance.ts"

const debtsOf = (cause: Cause.Cause<never>): readonly unknown[] =>
  cause.reasons.map((reason) =>
    Object.freeze({ kind: "cleanup-failed", cause: Cause.isInterruptReason(reason) ? "interrupted" : Cause.squash(Cause.fromReasons([reason])) }),
  )

/** One Scope with one build in it. Nothing is acquired before `prepare`. */
export function openInstanceOwner(build: Build, context: Context.Context<never>, failures: Failures): InstanceOwner {
  const stopped = () => failures.start("stopped")
  const scope = Scope.makeUnsafe()
  const run = Effect.runPromiseExitWith(context)
  let prepared = false
  let building: Fiber.Fiber<PluginInstance, StartFailure> | undefined
  let closing: Promise<CleanupReport> | undefined
  // Read through a call: `close` may run while `prepare` awaits.
  const isClosing = (): boolean => closing !== undefined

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
    throw isClosing() ? stopped() : Cause.squash(joined.value.cause)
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
