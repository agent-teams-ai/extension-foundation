import { defineNeeds, defineOperation } from "../../../../src/features/contract/index.ts"
import { Type } from "typebox"
import { issues, nothing, slack, whole } from "./fixtures.ts"

const inner = (uses: Parameters<typeof defineNeeds>) =>
  defineOperation("a/b/inner", { input: Type.Object({ p: Type.String(), t: Type.String() }), output: Type.Null(), uses: [] })
void inner

// All parts of the object, in both orders; each keeps what the other one set.
export const boundThenLimited = issues.create.on({ project: "p", team: { setting: "team" } }).with({ optional: true, why: "x" })
export const limitedThenBound = issues.create.with({ optional: true, why: "x" }).on({ project: "p", team: "t" })
export const everywhere = issues.create.on("every").with({ why: "x" })
defineOperation("a/b/both", {
  input: Type.Object({ p: Type.String(), t: Type.String() }), output: Type.Null(),
  uses: [boundThenLimited, limitedThenBound, everywhere, whole.on({ projectId: "p" }).with({ optional: true }), whole.on("every")],
})
export const later = whole.on({ projectId: "a" }).with({ why: "x" }).on({ projectId: "b" })

// @ts-expect-error every part of the object needs a target
issues.create.on({ project: "p" })
// @ts-expect-error a part that the object does not have
issues.create.on({ project: "p", team: "t", other: "o" })
// @ts-expect-error `with` keeps the duty to say which object
defineOperation("a/b/c", { input: Type.Object({ p: Type.String() }), output: Type.Null(), uses: [issues.create.with({ why: "x" })] })
// @ts-expect-error a capability without a limit accepts no `only`
slack.send.with({ only: { to: [] } })
// @ts-expect-error an operation has no limit
whole.on("every").with({ only: {} })
// @ts-expect-error an operation that touches no object has no `on`
nothing.on("every")
