import { defineLogic, definePlugin } from "@extension-foundation/core";
import { read, write } from "./contract";
import { counter } from "./state";
export default definePlugin({ id: "ivy/counter", logic: defineLogic({ counter }), contributes: [
  read.handle("read-handler", { run: () => import("./read") }),
  write.handle("write-handler", { run: () => import("./write") }),
] });
