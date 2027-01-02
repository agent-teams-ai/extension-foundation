export const runningBindings = [
  { module: "extension-foundation/host/running/default", slot: "schedule", provider: "extension-foundation/host/schedule-source/memory" },
  { module: "extension-foundation/host/running/default", slot: "installations", provider: "extension-foundation/host/installations/default" },
  { module: "extension-foundation/host/running/default", slot: "state-sets", provider: "extension-foundation/host/plugin-states/default" },
  { module: "extension-foundation/host/running/default", slot: "root-lifetime", provider: "extension-foundation/host/root-lifetime/default" },
  {
    module: "extension-foundation/host/running/default",
    slot: "instance-factory",
    provider: "extension-foundation/host/instance-factory/default",
  },
  { module: "extension-foundation/host/running/default", slot: "diagnostics", provider: "extension-foundation/host/diagnostics/default" },
  { module: "extension-foundation/host/running/default", slot: "history", provider: "extension-foundation/host/history/memory" },
  { module: "extension-foundation/host/running/default", slot: "rights", provider: "extension-foundation/host/rights/memory" },
]
