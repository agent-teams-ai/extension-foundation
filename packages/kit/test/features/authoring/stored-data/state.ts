import { defineState } from "@extension-foundation/core"
import { NewValue } from "./schemas.ts"

export const board = defineState("acme/sample/board", {
  value: NewValue, initial: { title: "", assignees: [] },
  steps: { "many-assignees": () => import("./many-assignees.ts") },
})
