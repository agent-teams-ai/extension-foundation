const access = "extension-foundation/host/access/default"
const row = (slot: string) => ({ module: access, slot, provider: `extension-foundation/host/${slot}/memory` })

export const accessBindings = [
  row("capabilities"), row("diagnostics"), row("grants"), row("questions"), row("rights"), row("settings"),
]
