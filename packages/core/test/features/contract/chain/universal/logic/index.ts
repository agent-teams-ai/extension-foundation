import { hide, refresh } from "./contract.ts"
export * from "./contract.ts"
export const handlers = [
  refresh.handle("refresh", { run: () => import("./refresh.ts") }),
  hide.handle("hide", { run: () => import("./hide.ts") }),
]
