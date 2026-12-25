import { definePoint, spot, tab, type Ctx } from "../../../../src/features/contract/index.ts"
import { Type } from "typebox"

export const reportTitle = definePoint("acme/reports/title", {
  kind: spot, input: Type.Object({ reportId: Type.String() }),
  at: ["before", "after"],
})
const edits = async () => ({ default: (_props: { ctx: Ctx<{ place: typeof reportTitle }> }) => null })

reportTitle.add("edits", { at: "after", view: edits })

// @ts-expect-error the application does not list this way
reportTitle.add("x", { at: "instead", view: edits })
// @ts-expect-error a contribution to a spot says where it stands
reportTitle.add("x", { view: edits })
// @ts-expect-error a spot lists its ways
definePoint("acme/reports/other", { kind: spot, input: Type.Object({}) })
// @ts-expect-error only a spot has `at`
definePoint("acme/reports/tabs", { kind: tab, input: Type.Object({}), at: ["before"] })
