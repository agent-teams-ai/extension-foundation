// plugin.ts
import { createTask } from "@acme/projects-contract";
import { entryPanels, historyTab } from "@bob/history-contract";
import { definePlugin } from "@extension-foundation/core";

export default definePlugin({
  id: "carol/rules",
  contributes: [
    entryPanels.add("risk", { title: "Risk", view: () => import("./panel") }),
    historyTab.change("shorter", { title: "Log" }),
    createTask.check("title", { run: () => import("./title") }),
    createTask.wrap("prefix", { run: () => import("./prefix") }),
    createTask.observe("count", { run: () => import("./count") }),
    createTask.replace("local", { run: () => import("./local-task") }),
  ],
})
