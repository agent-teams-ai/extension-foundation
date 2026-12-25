import { defineNeeds } from "../../../../../../src/features/contract/index.ts"
import { projects } from "../../app.ts"
import { notes } from "../notes-app/contract.ts"
export const workspaceNeeds = defineNeeds(projects.history.on({ id: "subject" }))
export const notesNeeds = defineNeeds(notes.list.on({ notebook: "subject" }))
