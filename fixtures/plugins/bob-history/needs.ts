// needs.ts: another plugin's operation is a need like any other
import { createTask, projectTabs } from "@acme/projects-contract";
import { defineNeeds, type Ctx } from "@extension-foundation/core";
import { projects } from "@notes/app-contract";

export const needs = defineNeeds(projects.read, createTask)
export type HistoryCtx = Ctx<{ needs: typeof needs; place: typeof projectTabs }>
