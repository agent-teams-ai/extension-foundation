export const installationsBindings = [
  {
    module: "extension-foundation/host/installations/default",
    slot: "storage",
    provider: "extension-foundation/host/storage/memory",
  },
  {
    module: "extension-foundation/host/plugin-states/default",
    slot: "storage",
    provider: "extension-foundation/host/storage/memory",
  },
  { module: "extension-foundation/host/plugin-states/default", slot: "custody", provider: "extension-foundation/host/installations/default" },
]
