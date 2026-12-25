import { definePlugin } from "../../../../../src/features/contract/index.ts"
import { entryPanels, historyTab } from "../history/contract.ts"
import { createTask } from "../projects/contract.ts"
export default definePlugin({
  id: "carol/rules",
  contributes: [
    entryPanels.add("risk", { title: "Risk", view: () => import("./panel.ts") }),
    historyTab.change("shorter", { title: "Log" }),
    createTask.check("title", { run: () => import("./title.ts") }),
    createTask.wrap("prefix", { run: () => import("./prefix.ts") }),
    createTask.observe("count", { run: () => import("./count.ts") }),
    createTask.replace("local", { run: () => import("./local-task.ts") }),
  ],
})
