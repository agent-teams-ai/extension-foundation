import { Effect } from "effect"
import type { Dependencies, ReverseChange } from "../ports/changes.ts"
import { oneWaySteps, reversePlan } from "../records/reverse-plan.ts"

export const oneWay = (deps: Dependencies, change: Omit<ReverseChange, "keep">) =>
  Effect.map(reversePlan(deps, { ...change, keep: [] }), oneWaySteps)
