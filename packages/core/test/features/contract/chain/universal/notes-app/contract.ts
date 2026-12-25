import { Type } from "typebox"
import { defineCapability, defineObject, definePoint, tab } from "../../../../../../src/features/contract/index.ts"
const notebook = defineObject("notes/notebook")
export const notes = { list: defineCapability("notes/notes.list", { input: Type.Object({ notebook: Type.String() }), output: Type.Array(Type.Object({ id: Type.String(), body: Type.String() })), effect: "read", object: notebook.from({ id: "notebook" }) }) }
export const notesPage = definePoint("notes/app/page", { kind: tab, input: Type.Object({ notebookId: Type.String() }) })
