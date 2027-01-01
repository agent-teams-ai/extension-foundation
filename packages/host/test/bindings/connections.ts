export const connectionsBindings = [
  { module: "extension-foundation/host/connections/default", slot: "commands", provider: "extension-foundation/host/commands/default" },
  { module: "extension-foundation/host/connections/default", slot: "grants", provider: "extension-foundation/host/grants/default" },
  { module: "extension-foundation/host/connections/default", slot: "place-choices", provider: "extension-foundation/host/place-choices/default" },
  { module: "extension-foundation/host/connections/default", slot: "questions", provider: "extension-foundation/host/questions/default" },
] as const
