import { defineNeeds, type Ctx } from "../../../../../src/features/contract/index.ts"
import { projects } from "../app.ts"
import { createTask, projectTabs } from "./contract.ts"
export const needs = defineNeeds(projects.read)
export type TabCtx = Ctx<{ needs: typeof needs; place: typeof projectTabs }>
export type TaskCtx = Ctx<{ operation: typeof createTask }>
