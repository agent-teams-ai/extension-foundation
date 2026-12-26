// The bindings of `host.root.ts`, written by hand. The chunk files of the other tests name in-memory
// neighbours as providers, so the lists of the whole Host are written out here.
import type { Binding } from "./wiring.ts"

const id = (name: string): string => `extension-foundation/host/${name}`
const row = (module: string, slot: string, provider: string): Binding => ({
  module: id(`${module}/default`), slot, provider: id(provider),
})

export const hostBindings: readonly Binding[] = [
  row("actions", "access", "access/test-allow-all"),
  row("actions", "capabilities", "capabilities/application"),
  row("actions", "diagnostics", "diagnostics/default"),
  row("actions", "events", "application-events/application"),
  row("actions", "history", "history/default"),
  row("actions", "running", "running/default"),
  row("actions", "storage", "storage/application"),
  row("calls", "access", "access/test-allow-all"),
  row("calls", "actions", "actions/default"),
  row("calls", "capabilities", "capabilities/application"),
  row("calls", "history", "history/default"),
  row("commands", "actions", "actions/default"),
  row("commands", "calls", "calls/default"),
  row("commands", "capabilities", "capabilities/application"),
  row("commands", "diagnostics", "diagnostics/default"),
  row("commands", "files", "files/application"),
  row("commands", "installations", "installations/default"),
  row("commands", "packages", "packages/default"),
  row("commands", "plugin-states", "plugin-states/default"),
  row("commands", "relation-graph", "relation-graph/default"),
  row("commands", "running", "running/default"),
  row("history", "diagnostics", "diagnostics/default"),
  row("history", "installations", "installations/default"),
  row("history", "plugin-history", "plugin-history/stand-in"),
  row("installations", "storage", "storage/application"),
  row("plugin-states", "storage", "storage/application"),
  row("instance-factory", "files", "files/application"),
  row("packages", "sources", "package-sources/application"),
  row("running", "diagnostics", "diagnostics/default"),
  row("running", "history", "history/default"),
  row("running", "instance-factory", "instance-factory/default"),
  row("running", "rights", "rights/stand-in"),
]
