import { implement } from "@get-modular/effect"
import { Effect } from "effect"
import { newRef } from "../adapters/new-ref.ts"
import { readSettings } from "../application/use-cases/read.ts"
import { removeSettings } from "../application/use-cases/remove.ts"
import { saveSettings } from "../application/use-cases/save.ts"
import { readSecret } from "../application/use-cases/secret.ts"
import type { PluginSettings } from "../contracts/settings.ts"
import { failures } from "./failures.ts"
import type { SettingsPorts } from "./settings.contracts.ts"
import { settingsDeclaration } from "./settings.declaration.ts"

export const settingsModule = implement<SettingsPorts>()(settingsDeclaration, (dependencies) =>
  Effect.sync(() => {
    const { storage, installations, "secret-store": secrets } = dependencies
    const sources = { storage, installations, secrets, failures, newRef }
    const settings: PluginSettings = Object.freeze({
      read: (key, subject) => readSettings(sources, key, subject),
      save: (key, subject, values, shown = {}) => saveSettings(sources, { key, subject }, values, shown),
      secret: (key, subject, name) => readSecret(sources, key, subject, name),
      removeAll: (key, what) => removeSettings(sources, key, what),
    } satisfies PluginSettings)
    return { instance: settings, capabilities: { "extension-foundation/host/settings": settings } }
  }),
)
