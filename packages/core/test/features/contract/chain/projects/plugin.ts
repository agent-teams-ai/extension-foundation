import { definePlugin } from "../../../../../src/features/contract/index.ts"
import { createTask, overviewTab, projectTabs } from "./contract.ts"
import { needs } from "./needs.ts"
export default definePlugin({
  id: "acme/projects",
  contributes: [
    projectTabs.add(overviewTab, { title: "Overview", uses: needs, view: () => import("./overview.tsx") }),
    createTask.handle("main", { run: () => import("./create-task.ts") }),
  ],
})
