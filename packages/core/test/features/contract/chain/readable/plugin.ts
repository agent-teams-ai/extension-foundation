import { definePlugin, schedule } from "../../../../../src/features/contract/index.ts"
import { projectTabs } from "../projects/contract.ts"
import { count, readerNeeds } from "./contract.ts"

export default definePlugin({
  id: "acme/readers",
  contributes: [
    schedule.add("tick", { every: "1h", uses: readerNeeds, run: () => import("./count.ts") }),
    projectTabs.add("panel", { title: "Panel", uses: readerNeeds, view: () => import("./view.ts") }),
    count.handle("main", { run: () => import("./handle.ts") }),
  ],
})
