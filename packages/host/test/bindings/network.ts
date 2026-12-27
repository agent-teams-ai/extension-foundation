const id = (name: string): string => `extension-foundation/host/${name}`

export const networkBindings = [
  { module: id("network/default"), slot: "allow", provider: id("network-allow/memory") },
  { module: id("network/default"), slot: "send", provider: id("network-send/memory") },
  { module: id("network/default"), slot: "settings", provider: id("settings/memory") },
]
