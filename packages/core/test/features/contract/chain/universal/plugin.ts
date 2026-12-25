import { defineNeeds, definePlugin } from "../../../../../src/features/contract/index.ts"
import { projectTabs } from "../projects/contract.ts"
import { notesPage } from "./notes-app/contract.ts"
import { handlers, hide, history, loadEntries, refresh } from "./logic/index.ts"
import { notesNeeds, workspaceNeeds } from "./connect/needs.ts"

const pageNeeds = defineNeeds(refresh, hide) // own operations are listed too

export default definePlugin({
  id: "bob/history",
  logic: history,
  contributes: [
    ...handlers,
    loadEntries.handle("workspace", { uses: workspaceNeeds, run: () => import("./connect/workspace.ts") }),
    loadEntries.handle("notes", { uses: notesNeeds, run: () => import("./connect/notes.ts") }),
    projectTabs.add("tab", { title: "History", uses: pageNeeds, input: { subject: "projectId" }, view: () => import("./views/page.tsx") }),
    notesPage.add("page", { title: "History", uses: pageNeeds, input: { subject: "notebookId" }, view: () => import("./views/page.tsx") }),
  ],
})
