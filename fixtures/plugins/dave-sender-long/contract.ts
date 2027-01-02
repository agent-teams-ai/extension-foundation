import { defineNeeds, defineOperation, defineSettings, defineState, http, secret, setting } from "@extension-foundation/core";
import { Type } from "typebox";

export const settings = defineSettings({
  url: setting(Type.String(), { title: "Address", default: "https://127.0.0.1:1", publicType: true }),
  key: secret({ title: "Key", sendTo: [{ setting: "url" }], publicType: true }),
})
export const remote = http.request.with({ only: { to: [{ setting: "url" }] }, optional: true })
export const send = defineOperation("dave/sender/send", {
  input: Type.Object({ text: Type.String() }),
  long: true,
  output: Type.Object({ status: Type.Integer() }),
  uses: [remote, settings],
})
export const status = defineOperation("dave/sender/status", {
  input: Type.Object({}),
  output: Type.Object({ ok: Type.Boolean() }),
  readOnly: true,
  allow: ["replace"],
})
export const sent = defineState("dave/sender/sent", { value: Type.String(), initial: "" })
export const mirrorNeeds = defineNeeds(remote, settings)

export const readSent = defineOperation("dave/sender/read-sent", { input: Type.Object({}), output: Type.Object({ value: Type.String() }), readOnly: true })
