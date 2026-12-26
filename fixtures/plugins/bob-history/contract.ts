// bob/history: contract.ts
import { projectTabs } from "@acme/projects-contract";
import { defineItem, definePoint, defineState, menuAction } from "@extension-foundation/core";
import { Type } from "typebox";

export const historyTab = defineItem(projectTabs, "bob/history/tab", { allow: ["change"] })
export const entryPanels = definePoint("bob/history/entry-panels", {
  kind: menuAction,
  input: Type.Object({ entryId: Type.String() }),
})
export const refreshed = defineState("bob/history/refreshed", { value: Type.String(), initial: "" })
