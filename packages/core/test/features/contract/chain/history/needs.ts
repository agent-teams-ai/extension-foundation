import { defineNeeds, type Ctx } from "../../../../../src/features/contract/index.ts"
import { projects } from "../app.ts"
import { createTask, projectTabs } from "../projects/contract.ts"
export const needs = defineNeeds(projects.read, createTask)
export type HistoryCtx = Ctx<{ needs: typeof needs; place: typeof projectTabs }>
