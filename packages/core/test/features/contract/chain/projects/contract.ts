import { Type } from "typebox"
import { defineItem, defineOperation, definePoint, tab } from "../../../../../src/features/contract/index.ts"
import { issues } from "../app.ts"
export const projectTabs = definePoint("acme/projects/tabs", { kind: tab, input: Type.Object({ projectId: Type.String() }) })
export const overviewTab = defineItem(projectTabs, "acme/projects/overview", { allow: ["change", "replace"] })
export const createTask = defineOperation("acme/projects/create-task", {
  input: Type.Object({ projectId: Type.String(), title: Type.String() }),
  output: Type.Object({ id: Type.String(), title: Type.String() }),
  allow: ["check", "wrap", "observe", "replace"],
  uses: [issues.create.on({ project: "projectId" })],
})
