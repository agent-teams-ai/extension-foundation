import { createHash } from "node:crypto";
import { describeCapability } from "@extension-foundation/core";
import type { Capabilities } from "@extension-foundation/host";
import { issues, projects, shapes } from "@notes/app-contract";
import { Compile } from "typebox/compile";
import type { Notes } from "./db/notes.ts";

const projectList = [{ id: "p1", name: "First" }];

const sha256 = (text: string): string => createHash("sha256").update(text).digest("hex");

/** The capabilities that plugins may use: the projects are a fixed list, an issue is a note. */
export function applicationCapabilities(notes: Notes): Capabilities {
  const list = [describeCapability(projects.read, sha256), describeCapability(issues.create, sha256)];
  const readInput = Compile(shapes.projectsRead.input);
  const createInput = Compile(shapes.issuesCreate.input);
  const runs = new Map<string, Capabilities["run"]>([
    ["app/projects.read", async (_id, input) => {
      if (!readInput.Check(input)) throw new TypeError("invalid input");
      const found = projectList.find(project => project.id === input.id);
      if (found === undefined) throw new Error("no such project: " + input.id);
      return { name: found.name };
    }],
    ["app/issues.create", async (_id, input) => {
      if (!createInput.Check(input)) throw new TypeError("invalid input");
      return notes.add({ project: input.project, title: input.title, text: "" });
    }],
  ]);
  return {
    list: () => list,
    async run(id, input, origin) {
      const run = runs.get(id);
      if (run === undefined) throw new Error("no such capability: " + id);
      return run(id, input, origin);
    },
  };
}
