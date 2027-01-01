import { createHash } from "node:crypto";
import { describeCapability, notify, type Json } from "@extension-foundation/core";
import { Type } from "typebox";
import { oneOwner, type Capabilities, type CapabilityInfo, type Rights } from "@extension-foundation/host";
import { issues, projects, shapes } from "@notes/app-contract";
import { Compile } from "typebox/compile";
import type { Notes } from "./db/notes.ts";

const projectList = [{ id: "p1", name: "First" }];

const sha256 = (text: string): string => createHash("sha256").update(text).digest("hex");

/** How this run of the application differs from the one the plugins were built for: `NOTES_APP`. */
export type Change = string | undefined;

function listOf(change: Change): readonly CapabilityInfo[] {
  const read: CapabilityInfo = { ...describeCapability(projects.read, sha256),
    importance: change === "important" ? "important" : "ordinary" };
  const create: CapabilityInfo = describeCapability(issues.create, sha256);
  const limit = { schema: { type: "object" }, required: change === "only-required" };
  switch (change) {
    case "split":
      return [read, { ...create, parts: ["app/issues.draft", "app/issues.publish"] },
        { ...create, id: "app/issues.draft" }, { ...create, id: "app/issues.publish" }];
    case "limit": case "only-required":
      return [read, { ...create, only: limit }];
    case "renamed":
      return [read, { ...create, id: "app/tasks.create", renamedFrom: ["app/issues.create"] }];
    case "absent":
      return [read];
    default:
      return [read, create];
  }
}

/** The capabilities that plugins may use: the projects are a fixed list, an issue is a note. */
export function applicationCapabilities(notes: Notes, change?: Change, notification?: Capabilities["run"]): Capabilities {
  const descriptor = describeCapability(notify, sha256);
  const list = [...listOf(change), ...(notification === undefined ? [] : [descriptor])];
  const readInput = Compile(shapes.projectsRead.input);
  const createInput = Compile(shapes.issuesCreate.input);
  const notificationInput = Compile(Type.Unsafe<Json>(descriptor.input));
  const create: Capabilities["run"] = async (_id, input) => {
    if (!createInput.Check(input)) throw new TypeError("invalid input");
    return notes.add({ project: input.project, title: input.title, text: "" });
  };
  const runs = new Map<string, Capabilities["run"]>([
    ["app/projects.read", async (_id, input) => {
      if (!readInput.Check(input)) throw new TypeError("invalid input");
      const found = projectList.find(project => project.id === input.id);
      if (found === undefined) throw new Error("no such project: " + input.id);
      return { name: found.name };
    }],
    ...["app/issues.create", "app/issues.draft", "app/issues.publish", "app/tasks.create"]
      .map(id => [id, create] as const),
  ]);
  return {
    list: () => list,
    async run(id, input, origin) {
      if (id === "host/notify" && notification !== undefined) {
        if (!notificationInput.Check(input)) throw new TypeError("invalid notification");
        return notification(id, input, origin);
      }
      const run = runs.get(id);
      if (run === undefined) throw new Error("no such capability: " + id);
      return run(id, input, origin);
    },
  };
}

/** One person owns the application; the change `rule` forbids to create notes, whatever was granted. */
export function applicationRights(person: string, change?: Change): Rights {
  const owner = oneOwner(person);
  if (change !== "rule") return owner;
  return {
    ...owner,
    may: async (subject, area, questions) => (await owner.may(subject, area, questions))
      .map((allowed, index) => allowed && questions.at(index)?.action !== "app/issues.create"),
  };
}
