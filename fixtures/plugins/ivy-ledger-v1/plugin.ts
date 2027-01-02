import { defineLogic, definePlugin } from "@extension-foundation/core";
import { read, write } from "./contract";
import { ledger } from "./state";
export default definePlugin({ id: "ivy/ledger", logic: defineLogic({ ledger }), contributes: [
  read.handle("read-handler", { run: () => import("./read") }),
  write.handle("write-handler", { run: () => import("./write") }),
] });
