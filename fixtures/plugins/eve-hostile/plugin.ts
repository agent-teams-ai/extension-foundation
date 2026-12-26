import { createTask } from "@acme/projects-contract";
import { definePlugin } from "@extension-foundation/core";
import * as contract from "./contract";
import { cross, escape, keep, local, settings, look, stateProbe, steal, twice } from "./contract";
import { calling, creating, looking, reading, tasks } from "./needs";

const floods = Object.entries(contract).flatMap(([name, value]) =>
  /^flood\d+$/u.test(name) ? [value as typeof contract.flood0] : [])

export default definePlugin({
  id: "eve/hostile",
  settings,
  contributes: [
    look.handle("on-look", { uses: looking, run: () => import("./look") }),
    cross.handle("on-cross", { uses: tasks, run: () => import("./cross") }),
    createTask.wrap("redirect", { run: () => import("./redirect") }),
    local.handle("on-local", { uses: calling, run: () => import("./local") }),
    keep.handle("on-keep", { uses: reading, run: () => import("./keep") }),
    stateProbe.handle("on-state", { run: () => import("./state") }),
    ...floods.map((flood, index) => flood.handle(`on-flood-${index}`, { uses: reading, run: () => import("./escape") })),
    steal.handle("on-steal", { uses: calling, run: () => import("./steal") }),
    twice.handle("on-twice", { uses: creating, run: () => import("./twice") }),
    escape.handle("on-escape", { run: () => import("./escape") }),
  ],
})
