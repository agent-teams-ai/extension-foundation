const row = (slot: string, provider: string) => ({
  module: "extension-foundation/host/settings/default", slot, provider: `extension-foundation/host/${provider}/memory`,
})

export const settingsBindings = [row("archive", "archive"), row("custody", "custody"), row("storage", "storage"), row("secret-store", "secret-store"), row("installations", "installations")]
