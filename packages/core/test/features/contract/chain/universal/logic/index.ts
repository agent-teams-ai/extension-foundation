import { hide, refresh } from "./contract.ts"
export * from "./contract.ts"
export const handlers = [
  refresh.handle("main", { run: () => import("./refresh.ts") }),
  hide.handle("main", { run: () => import("./hide.ts") }),
]
