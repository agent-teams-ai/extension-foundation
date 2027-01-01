import { Effect, Exit, Scope } from "effect"

/** One retained close of the delivery scope. A bounded waiter cannot cancel its cleanup. */
export const deliveryScope = Effect.gen(function* () {
  const context = yield* Effect.context()
  const scope = yield* Scope.make()
  let closing: Promise<void> | undefined
  const stop = (): Promise<void> => {
    closing ??= Effect.runPromiseWith(context)(Scope.close(scope, Exit.void))
    void closing.catch(() => {})
    return closing
  }
  return { scope, stop }
})
