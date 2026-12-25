// The application and plugin definitions that the acceptance files share.
import { Type } from "typebox"
import { defineCapability, defineObject, defineOperation } from "../../../../src/features/contract/index.ts"

const project = defineObject("acme/project")
export const http = {
  request: defineCapability("acme/http.request", {
    input: Type.Object({ url: Type.String() }), output: Type.Null(), effect: "send",
    only: { schema: Type.Object({ to: Type.Array(Type.String()) }), required: true },
  }),
}
export const slack = {
  send: defineCapability("acme/slack.send", { input: Type.Object({ text: Type.String() }), output: Type.Null(), effect: "send" }),
}
export const issues = {
  create: defineCapability("acme/issues.create", {
    input: Type.Object({ project: Type.String(), team: Type.String() }), output: Type.Null(), effect: "send",
    object: project.from({ id: ["project", "team"] }),
  }),
}
export const whole = defineOperation("acme/projects/whole", { input: Type.Object({ projectId: Type.String() }), output: Type.Null(), object: "projectId" })
export const nothing = defineOperation("acme/projects/nothing", { input: Type.Object({ projectId: Type.String() }), output: Type.Null(), object: "none" })
