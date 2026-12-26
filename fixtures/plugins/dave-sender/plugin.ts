import { definePlugin } from "@extension-foundation/core";
import { noteSaved } from "@notes/app-contract";
import { mirrorNeeds, send, settings, status } from "./contract";

export default definePlugin({
  id: "dave/sender",
  settings,
  contributes: [
    send.handle("deliver", { run: () => import("./send") }),
    status.handle("report", { run: () => import("./status") }),
    noteSaved.observe("mirror", { uses: mirrorNeeds, run: () => import("./mirror") }),
  ],
})
