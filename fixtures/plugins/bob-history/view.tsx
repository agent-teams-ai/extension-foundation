// view.tsx: a view that shows other plugins inside itself
import { createTask } from "@acme/projects-contract";
import { Action, Place, Stack } from "@extension-foundation/core/ui/react";
import { entryPanels } from "./contract";
import type { HistoryCtx } from "./needs";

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
