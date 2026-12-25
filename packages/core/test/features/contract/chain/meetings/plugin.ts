import { commands, definePlugin, type Host } from "../../../../../src/features/contract/index.ts"
import { createIssues, meetingEnded } from "./contract.ts"
import { needs } from "./needs.ts"
export default definePlugin({
  id: "acme/meetings",
  contributes: [
    meetingEnded.observe("tasks", { uses: needs, run: () => import("./tasks.ts") }),
    commands.add("tasks-command", { title: "Create tasks", run: createIssues, suggestKey: "mod+shift+t" }),
  ],
})
export async function application(host: Host) {
  await host.emit(meetingEnded, { meetingId: "m1" }, { eventId: "e1", subject: "u1" })
}
