// acme/projects: contract.ts, published as the contract package
import { defineItem, defineOperation, definePoint, tab } from "@extension-foundation/core";
import { issues } from "@notes/app-contract";
import { Type } from "typebox";

export const projectTabs = definePoint("acme/projects/tabs", {
  kind: tab,
  input: Type.Object({ projectId: Type.String() }),
})
export const overviewTab = defineItem(projectTabs, "acme/projects/overview", {
  allow: ["change", "replace"],
})
export const createTask = defineOperation("acme/projects/create-task", {
  input: Type.Object({ projectId: Type.String(), title: Type.String() }),
  output: Type.Object({ id: Type.String(), title: Type.String() }),
  object: "projectId",
  allow: ["check", "wrap", "observe", "replace"],
  uses: [issues.create.on({ project: "projectId" })],
})
