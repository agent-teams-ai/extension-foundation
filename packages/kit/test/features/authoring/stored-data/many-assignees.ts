import { defineStep } from "@extension-foundation/core"
import type { Static } from "typebox"
import { Value } from "typebox/value"
import { NewValue, OldValue } from "./schemas.ts"

export default defineStep<Static<typeof OldValue>, Static<typeof NewValue>>({
  up: ({ assignee, ...rest }) => ({ ...rest, assignees: assignee === null ? [] : [assignee] }),
  down: ({ assignees, ...rest }) => ({ ...rest, assignee: assignees[0] ?? null }),
  examples: [Value.Create(OldValue), { title: "Report", assignee: "ann" }, { title: "Empty", assignee: null }],
})
