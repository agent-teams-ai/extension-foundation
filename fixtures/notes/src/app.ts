import { createHash } from "node:crypto";
import { canonicalJson, withoutTexts } from "@extension-foundation/core";
import type { Capabilities, CapabilityInfo } from "@extension-foundation/host";
import { shapes } from "@notes/app-contract";
import type { TSchema } from "typebox";
import { Compile } from "typebox/compile";
import type { Notes } from "./db/notes.ts";

const projectList = [{ id: "p1", name: "First" }];

const json = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

/** The contract of a capability: its schemas without texts and its effect. */
function described(id: string, shape: { readonly input: TSchema; readonly output: TSchema;
  readonly effect: CapabilityInfo["effect"] }): CapabilityInfo {
  const input = json(shape.input) as CapabilityInfo["input"];
  const output = json(shape.output) as CapabilityInfo["output"];
  const contract = canonicalJson(json({ input: withoutTexts(input), output: withoutTexts(output),
    effect: shape.effect }));
  return { id, effect: shape.effect, input, output,
    contract: "sha256:" + createHash("sha256").update(contract).digest("hex") };
}

/** The capabilities that plugins may use: the projects are a fixed list, an issue is a note. */
export function applicationCapabilities(notes: Notes): Capabilities {
  const list = [described("app/projects.read", shapes.projectsRead),
    described("app/issues.create", shapes.issuesCreate)];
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
