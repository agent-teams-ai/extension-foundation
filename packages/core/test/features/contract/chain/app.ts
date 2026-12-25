import { Type } from "typebox"
import { defineCapability, defineObject, listed } from "../../../../src/features/contract/index.ts"
const project = defineObject("acme/project")
export const issues = { create: defineCapability("acme/issues.create", { input: Type.Object({ project: Type.String(), title: Type.String() }), output: Type.Object({ id: Type.String() }), effect: "send", object: project.from({ id: "project" }) }) }
export const projects = {
  read: defineCapability("acme/projects.read", { input: Type.Object({ id: Type.String() }), output: Type.Object({ name: Type.String() }), effect: "read", object: project.from({ id: "id" }) }),
  list: defineCapability("acme/projects.list", { input: Type.Object({}), output: listed(Type.Object({ id: Type.String(), name: Type.String() })), effect: "read" }),
  history: defineCapability("acme/projects.history", { input: Type.Object({ id: Type.String() }), output: Type.Array(Type.Object({ id: Type.String(), title: Type.String() })), effect: "read", object: project.from({ id: "id" }) }),
}
