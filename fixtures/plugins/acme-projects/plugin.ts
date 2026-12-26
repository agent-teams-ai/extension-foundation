// plugin.ts
import { definePlugin } from "@extension-foundation/core";
import { createTask, overviewTab, projectTabs } from "./contract";
import { needs } from "./needs";

export default definePlugin({
  id: "acme/projects",
  contributes: [
    projectTabs.add(overviewTab, { title: "Overview", uses: needs, view: () => import("./overview") }),
    createTask.handle("main", { run: () => import("./create-task") }),
  ],
})
