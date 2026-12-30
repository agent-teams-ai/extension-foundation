import { defineLogic, definePlugin } from "@extension-foundation/core";
import { noteSaved } from "@notes/app-contract";
import { mirrorNeeds, readSent, send, sent, settings, status } from "./contract";

export default definePlugin({
  id: "dave/sender",
  settings,
  logic: defineLogic({ sent }),
  contributes: [
    readSent.handle("read-sent-handler", { run: () => import("./read-sent") }),
    send.handle("deliver", { run: () => import("./send") }),
    status.handle("report", { run: () => import("./status") }),
    noteSaved.observe("mirror", { uses: mirrorNeeds, run: () => import("./mirror") }),
  ],
})
