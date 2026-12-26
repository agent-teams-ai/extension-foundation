export const historyBindings = [
  {
    module: "extension-foundation/host/history/default",
    slot: "diagnostics",
    provider: "extension-foundation/host/diagnostics/memory",
  },
  {
    module: "extension-foundation/host/history/default",
    slot: "installations",
    provider: "extension-foundation/host/installations/memory",
  },
  {
    module: "extension-foundation/host/history/default",
    slot: "plugin-history",
    provider: "extension-foundation/host/plugin-history/memory",
  },
]
