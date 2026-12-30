import { implement } from "@get-modular/effect"
import { Clock, Effect } from "effect"
import { CallFailed } from "../../plugin-instance/contracts/errors.ts"
import { newActivity } from "../adapters/activity.ts"
import { clockDeadline } from "../adapters/deadline.ts"
import { captureCall } from "../application/records/call-entry.ts"
import { runCall } from "../application/use-cases/run-call.ts"
import { runNestedCall } from "../application/use-cases/run-nested-call.ts"
import type { Calls } from "../contracts/calls.ts"
import type { CallsPorts } from "./calls.contracts.ts"
import { callsDeclaration } from "./calls.declaration.ts"

export const callsModule = implement<CallsPorts>()(callsDeclaration, ({ actions, access, capabilities, history, "root-lifetime": rootLifetime }) =>
  Effect.gen(function* () {
    const clock = yield* Clock.Clock
    const dependencies = {
      now: () => clock.currentTimeMillisUnsafe(),
      actions,
      rootLifetime,
      access,
      capabilities,
      history,
      newActivity,
      deadline: clockDeadline,
      refused: (refusal: ConstructorParameters<typeof CallFailed>[0]) => new CallFailed(refusal),
      scope: yield* Effect.scope,
    }
    const calls: Calls = Object.freeze({
      capture: (request, source) => captureCall(dependencies, { request, source }),
      callNested: (request, lifetime, authority) => runNestedCall(dependencies, request, lifetime, authority),
      call: (request, expected) => runCall(dependencies, request, expected),
    } satisfies Calls)
    return { instance: calls, capabilities: { "extension-foundation/host/calls": calls } }
  }),
)
