export const callsBindings = [
  {
    module: "extension-foundation/host/calls/default",
    slot: "access",
    provider: "extension-foundation/host/access/memory",
  },
  {
    module: "extension-foundation/host/calls/default",
    slot: "actions",
    provider: "extension-foundation/host/actions/memory",
  },
  {
    module: "extension-foundation/host/calls/default",
    slot: "capabilities",
    provider: "extension-foundation/host/capabilities/memory",
  },
  {
    module: "extension-foundation/host/calls/default",
    slot: "history",
    provider: "extension-foundation/host/history/memory",
  },
  { module: "extension-foundation/host/calls/default", slot: "root-lifetime", provider: "extension-foundation/host/root-lifetime/memory" },
]
