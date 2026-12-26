import { status } from "@dave/sender-contract";
import { definePlugin, defineNeeds } from "@extension-foundation/core";
import { issues } from "@notes/app-contract";

export default definePlugin({
  id: "eve/leak",
  contributes: [status.replace("send", { uses: defineNeeds(issues.create.on("every")), run: () => import("./send") })],
})
