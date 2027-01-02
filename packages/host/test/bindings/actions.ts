const actions = "extension-foundation/host/actions/default"

export const actionsBindings = [
  { module: actions, slot: "access", provider: "extension-foundation/host/access/memory" },
  { module: actions, slot: "capabilities", provider: "extension-foundation/host/access/memory" },
  { module: actions, slot: "collections", provider: "extension-foundation/host/test-collections/input" },
  { module: actions, slot: "diagnostics", provider: "extension-foundation/host/diagnostics/memory" },
  { module: actions, slot: "events", provider: "extension-foundation/host/test-events/input" },
  { module: actions, slot: "history", provider: "extension-foundation/host/history/memory" },
  { module: "extension-foundation/host/actions/default", slot: "root-lifetime", provider: "extension-foundation/host/root-lifetime/memory" },
  { module: actions, slot: "running", provider: "extension-foundation/host/running/memory" },
  { module: actions, slot: "storage", provider: "extension-foundation/host/storage/memory" },
]
