export const guardedStatesBindings = [
  { module: "extension-foundation/host/guarded-states/default", slot: "access", provider: "extension-foundation/host/access/memory" },
  { module: "extension-foundation/host/guarded-states/default", slot: "grants", provider: "extension-foundation/host/grants/memory" },
  { module: "extension-foundation/host/guarded-states/default", slot: "plugin-states", provider: "extension-foundation/host/plugin-states/memory" },
  { module: "extension-foundation/host/guarded-states/default", slot: "rights", provider: "extension-foundation/host/rights/memory" },
]
