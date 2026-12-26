import { implement } from "@get-modular/effect"
import { Effect } from "effect"
import { CallFailed } from "../../plugin-instance/contracts/errors.ts"
import { newActivity } from "../adapters/activity.ts"
import { clockDeadline } from "../adapters/deadline.ts"
import { runCall } from "../application/use-cases/run-call.ts"
import type { Calls } from "../contracts/calls.ts"
import type { CallsPorts } from "./calls.contracts.ts"
import { callsDeclaration } from "./calls.declaration.ts"

export const callsModule = implement<CallsPorts>()(callsDeclaration, ({ actions, access, capabilities, history }) =>
  Effect.gen(function* () {
    const dependencies = {
      actions,
      access,
      capabilities,
      history,
      newActivity,
      deadline: clockDeadline,
      refused: (refusal: ConstructorParameters<typeof CallFailed>[0]) => new CallFailed(refusal),
      scope: yield* Effect.scope,
    }
    const calls: Calls = Object.freeze({
      call: (request) => runCall(dependencies, request),
    } satisfies Calls)
    return { instance: calls, capabilities: { "extension-foundation/host/calls": calls } }
  }),
)
