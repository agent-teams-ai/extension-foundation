import { Type } from "typebox"
import { defineCapability, defineEvent, defineObject, defineOperation, defineState, defineSettings, definePoint, secret, tab } from "../../../../../src/features/contract/index.ts"

export const meeting = defineObject("acme/meeting")
export const meetingEnded = defineEvent("acme/meeting-ended", {
  data: Type.Object({ meetingId: Type.String() }),
  object: meeting.from({ id: "meetingId" }),
})

export const task = defineObject("acme/task")
export const tasks = { read: defineCapability("acme/tasks.read", { input: Type.Object({ teamId: Type.String(), taskId: Type.String() }), output: Type.Object({ title: Type.String() }), effect: "read", object: task.from({ id: ["teamId", "taskId"] }) }) }
export const openTask = defineOperation("acme/meetings/open-task", {
  input: Type.Object({ team: Type.String(), task: Type.String() }), output: Type.Null(),
  object: ["team", "task"],   uses: [tasks.read.on({ teamId: "team", taskId: "task" })],
})

export const createIssues = defineOperation("acme/meetings/create-tasks", {
  input: Type.Object({ meetingId: Type.String() }), output: Type.Null(), long: true,
})

export const repository = defineObject("acme/repository")
export const summary = defineState("acme/meetings/summary", { key: Type.Object({ repositoryId: Type.String() }), value: Type.String(), initial: "", for: "object", object: repository.from({ id: "repositoryId" }) })
export const shared = defineState("acme/meetings/shared", { value: Type.String(), initial: "", for: "everyone" })
export const mine = defineState("acme/meetings/mine", { value: Type.String(), initial: "", for: "person" })

export const summaryPage = definePoint("acme/meetings/summary-page", { kind: tab, input: Type.Object({ meetingId: Type.String() }) })

export const settings = defineSettings({
  token: secret({ title: "GitHub token", sendTo: ["https://api.github.com"] }),
  team: secret({ title: "Team token", sendTo: [{ setting: "serverUrl" }], for: "everyone" }),
})
