export const runningBindings = [
  {
    module: "extension-foundation/host/running/default",
    slot: "instance-factory",
    provider: "extension-foundation/host/instance-factory/default",
  },
  { module: "extension-foundation/host/running/default", slot: "diagnostics", provider: "extension-foundation/host/diagnostics/default" },
  { module: "extension-foundation/host/running/default", slot: "history", provider: "extension-foundation/host/history/stand-in" },
  { module: "extension-foundation/host/running/default", slot: "rights", provider: "extension-foundation/host/rights/stand-in" },
]
