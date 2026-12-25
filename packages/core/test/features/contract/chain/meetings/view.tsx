import { defineNeeds, type Ctx } from "../../../../../src/features/contract/index.ts"
import { Action } from "../../../../../src/features/ui-react/index.ts"
import { createIssues, summaryPage } from "./contract.ts"
export const viewNeeds = defineNeeds(createIssues)
export function Buttons({ ctx }: { ctx: Ctx<{ needs: typeof viewNeeds; place: typeof summaryPage }> }) {
  return <>
    <Action label="Create tasks" run={ctx.prepare(createIssues, { meetingId: ctx.input.meetingId })} />
    <Action label="Save" onPress={() => {}} />
  </>
}
