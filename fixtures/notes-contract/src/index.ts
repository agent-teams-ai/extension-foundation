import { defineCapability, defineEvent, defineObject } from "@extension-foundation/core";
import { Type } from "typebox";

/** The schemas and effects, for the application that answers the capabilities. */
export const shapes = {
  projectsRead: {
    input: Type.Object({ id: Type.String() }, { additionalProperties: false }),
    output: Type.Object({ name: Type.String() }),
    effect: "read",
  },
  issuesCreate: {
    input: Type.Object({ project: Type.String(), title: Type.String() }),
    output: Type.Object({ id: Type.String() }),
    effect: "send",
  },
} as const;

export const objectTypes = { project: "app/project", note: "app/note" } as const;
export const project = defineObject(objectTypes.project);
export const note = defineObject(objectTypes.note);

export const projects = {
  read: defineCapability("app/projects.read", { ...shapes.projectsRead, object: project.from({ id: "id" }) }),
};
export const issues = {
  create: defineCapability("app/issues.create", { ...shapes.issuesCreate, object: project.from({ id: "project" }) }),
};
export const noteSaved = defineEvent("notes/note-saved", { data: Type.Object({ id: Type.String() }) });
