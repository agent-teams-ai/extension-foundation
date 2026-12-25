import { definePlugin, schedule } from "../../../../../src/features/contract/index.ts"
import { projectTabs } from "../projects/contract.ts"
import { historyTab } from "./contract.ts"
import { needs } from "./needs.ts"
export default definePlugin({
  id: "bob/history",
  contributes: [
    projectTabs.add(historyTab, { title: "History", uses: needs, view: () => import("./view.tsx") }),
    schedule.add("refresh", { every: "1h", run: () => import("./refresh.ts") }),
  ],
})
