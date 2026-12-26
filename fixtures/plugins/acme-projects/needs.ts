// needs.ts
import { defineNeeds, type Ctx } from "@extension-foundation/core";
import { projects } from "@notes/app-contract";
import { createTask, projectTabs } from "./contract";

export const needs = defineNeeds(projects.read)
export type TabCtx = Ctx<{ needs: typeof needs; place: typeof projectTabs }>
export type TaskCtx = Ctx<{ operation: typeof createTask }>
