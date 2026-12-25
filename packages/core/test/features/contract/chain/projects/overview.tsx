import { Text, useCall } from "../../../../../src/features/ui-react/index.ts"
import type { TabCtx } from "./needs.ts"
export default function Overview({ ctx }: { ctx: TabCtx }) {
  const project = useCall(() => ctx.projects.read({ id: ctx.input.projectId }), [ctx.input.projectId])
  return <Text>{project.value?.name ?? "..."}</Text>
}
