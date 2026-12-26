// overview.tsx: a view is a React component made of standard components
import { Text, useCall } from "@extension-foundation/core/ui/react";
import type { TabCtx } from "./needs";

export default function Overview({ ctx }: { ctx: TabCtx }) {
  const project = useCall(() => ctx.projects.read({ id: ctx.input.projectId }), [ctx.input.projectId])
  return <Text>{project.value?.name ?? "..."}</Text>
}
