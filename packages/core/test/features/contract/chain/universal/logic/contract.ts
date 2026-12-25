import { Type } from "typebox"
import { defineLogic, defineOperation, defineState } from "../../../../../../src/features/contract/index.ts"
export const Subject = Type.Object({ subject: Type.String() })
export const Entry = Type.Object({ id: Type.String(), text: Type.String() })

// a request: the plugin needs it, somebody else answers
export const loadEntries = defineOperation("bob/history/load-entries", {
  input: Subject, output: Type.Array(Entry), object: "subject", allow: ["handle"],
})
// state: only logic writes it, views read and watch
export const entries = defineState("bob/history/entries", {
  key: Subject, value: Type.Array(Entry), initial: [],
})
export const refresh = defineOperation("bob/history/refresh", {
  input: Subject, output: Type.Null(), uses: [loadEntries.on({ subject: "subject" })],
})
export const hide = defineOperation("bob/history/hide", { input: Subject, output: Type.Null() })
export const history = defineLogic({ entries, refresh, hide })
