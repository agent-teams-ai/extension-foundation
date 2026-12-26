import { request } from "./process.ts";

const createTask = "acme/projects/create-task";
const yes = (contribution: string, target: string) => ({ contribution, target, object: "every", lasts: "always" });

/** What the scenarios of the main stage need. A contribution gets nothing that is not written here. */
export const grants = [
  request("allow", { plugin: "acme/projects", grants: [yes("acme/projects/main", "app/issues.create")] }),
  request("allow", { plugin: "carol/rules", grants: ["title", "prefix", "count", "local"]
    .map(name => yes("carol/rules/" + name, createTask)) }),
];
