import { Type } from "typebox"
import { defineItem, definePoint, defineState, menuAction } from "../../../../../src/features/contract/index.ts"
import { projectTabs } from "../projects/contract.ts"
export const historyTab = defineItem(projectTabs, "bob/history/tab", { allow: ["change"] })
export const entryPanels = definePoint("bob/history/entry-panels", { kind: menuAction, input: Type.Object({ entryId: Type.String() }) })
export const refreshed = defineState("bob/history/refreshed", { value: Type.String(), initial: "" })
