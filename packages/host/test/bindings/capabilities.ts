const id = (name: string): string => `extension-foundation/host/${name}`

export const capabilitiesBindings = [
  { module: id("capabilities/default"), slot: "application-capabilities", provider: id("application-capabilities/memory") },
  { module: id("capabilities/default"), slot: "network", provider: id("network/memory") },
]
