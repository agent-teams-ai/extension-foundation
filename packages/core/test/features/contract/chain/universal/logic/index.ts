import { hide, refresh } from "./contract.ts"
export * from "./contract.ts"
export const handlers = [
  refresh.handle("refresh-main", { run: () => import("./refresh.ts") }),
  hide.handle("hide-main", { run: () => import("./hide.ts") }),
]
