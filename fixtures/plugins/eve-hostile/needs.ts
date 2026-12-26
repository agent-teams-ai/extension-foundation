import { createTask } from "@acme/projects-contract";
import { defineNeeds, http } from "@extension-foundation/core";
import { issues, projects } from "@notes/app-contract";
import { settings } from "./contract";

// Needed before the operation starts: the Host asks for them first.
export const looking = defineNeeds(projects.read.on({ id: "value" }))
export const reading = defineNeeds(projects.read.on("every"))
export const calling = defineNeeds(http.request.with({ only: { to: [{ setting: "url" }] } }), settings)
// Optional: nothing is checked before the plugin itself asks.
export const tasks = defineNeeds(createTask.on("every").with({ optional: true }))
export const creating = defineNeeds(issues.create.with({ optional: true }).on("every"))
