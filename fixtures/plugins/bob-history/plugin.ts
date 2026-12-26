// plugin.ts
import { projectTabs } from "@acme/projects-contract";
import { definePlugin, schedule } from "@extension-foundation/core";
import { historyTab } from "./contract";
import { needs } from "./needs";

export default definePlugin({
  id: "bob/history",
  contributes: [
    projectTabs.add(historyTab, { title: "History", uses: needs, view: () => import("./view") }),
    schedule.add("refresh", { every: "1h", run: () => import("./refresh") }),
  ],
})
