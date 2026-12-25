import { Action, Place, Stack } from "../../ui-react.ts"
import { createTask } from "../projects/contract.ts"
import { entryPanels } from "./contract.ts"
import type { HistoryCtx } from "./needs.ts"
export default function History({ ctx }: { ctx: HistoryCtx }) {
  const create = () =>
    ctx.call(createTask, { projectId: ctx.input.projectId, title: "Review history" })
  return (
    <Stack gap="medium">
      <Action label="Create a task" onPress={create} />
      <Place point={entryPanels} input={{ entryId: "latest" }} />
    </Stack>
  )
}
