import type { Manifest, ManifestSetting } from "@extension-foundation/core"
import { declareModule } from "@get-modular/assembly"
import { required } from "@get-modular/core"
import { effectFor, group, implement } from "@get-modular/effect"
import { Context, Effect } from "effect"
import {
  InstallationsContract,
  PluginStorageContract,
} from "../../../src/features/installations/composition/installations.contracts.ts"
import type { Installations } from "../../../src/features/installations/contracts/installations.ts"
import type { PluginStorage } from "../../../src/features/installations/contracts/storage.ts"
import type { Subject } from "../../../src/features/installations/contracts/subject.ts"
import { createMemoryStorage } from "../../../src/features/installations/testing/memory-storage.ts"
import {
  PluginSettingsContract,
  SecretStoreContract,
} from "../../../src/features/settings/composition/settings.contracts.ts"
import type { SettingsPorts } from "../../../src/features/settings/composition/settings.contracts.ts"
import { settingsGroup } from "../../../src/features/settings/composition/settings.group.ts"
import type { PluginSettings, SecretStore } from "../../../src/features/settings/index.ts"
import { createMemorySecrets } from "../../../src/features/settings/testing/memory-secrets.ts"

export const key = { area: "w1", plugin: "acme/notes" }
export const ann: Subject = { kind: "person", id: "ann" }
export const bob: Subject = { kind: "person", id: "bob" }

export const value = (
  name: string,
  extra: Partial<Extract<ManifestSetting, { kind: "value" }>> = {},
): ManifestSetting => ({
  kind: "value", name, title: name, schema: { type: "string" }, default: "", for: "person", ...extra,
})
export const secretSetting = (
  name: string,
  sendTo: Extract<ManifestSetting, { kind: "secret" }>["sendTo"] = ["https://api.example.com"],
  who: "person" | "everyone" = "person",
): ManifestSetting => ({ kind: "secret", name, title: name, sendTo, for: who })

const manifestOf = (settings: readonly ManifestSetting[]): Manifest => ({
  format: 1, id: "acme/notes", version: "1.0.0", title: "Notes", builtWith: "0.0.0",
  contributes: [], needs: [], opens: { places: [], items: [], operations: [], events: [] },
  requires: [], state: [], settings, environment: [], files: [],
})

/** A secret store that records what it keeps, so that orphans can be seen. */
export function trackedSecrets() {
  const inner = createMemorySecrets()
  const refs = new Set<string>()
  const failing = new Set<"put" | "get" | "remove">()
  const fail = (step: "put" | "get" | "remove", value = ""): void => {
    if (failing.has(step)) throw new Error(`${step} failed for ${value}`)
  }
  const store: SecretStore = {
    put: async (ref, value) => {
      fail("put", value)
      await inner.put(ref, value)
      refs.add(ref)
    },
    get: async (ref) => {
      fail("get")
      return await inner.get(ref)
    },
    remove: async (ref) => {
      fail("remove")
      await inner.remove(ref)
      refs.delete(ref)
    },
  }
  return { store, refs, failing }
}

const owner = { authority: "extension-foundation", path: ["host"] }
const input = (contract: typeof PluginStorageContract | typeof SecretStoreContract | typeof InstallationsContract, name: string) =>
  declareModule({
    moduleId: `extension-foundation/host/${name}`,
    implementationId: `extension-foundation/host/${name}/memory`,
    owner,
    provides: [contract.provide()],
    slots: [],
  })
const rootDeclaration = declareModule({
  moduleId: "extension-foundation/host/test-root", implementationId: "extension-foundation/host/test-root/default",
  owner, provides: [], slots: [PluginSettingsContract.slot("settings", required())],
})

export class Roots extends Context.Service<Roots, { readonly feature: { readonly settings: PluginSettings } }>()(
  "test/settings/Roots",
) {}

export interface World {
  settings: readonly ManifestSetting[]
  installed: boolean
  readonly storage: PluginStorage
  readonly secrets: ReturnType<typeof trackedSecrets>
}

export const world = (settings: readonly ManifestSetting[], storage = createMemoryStorage()): World =>
  ({ settings, installed: true, storage, secrets: trackedSecrets() })

const installationsOf = (given: World): Installations => ({
  get: (plugin) => Effect.sync(() => given.installed
    ? { key: plugin, revision: 1, version: "1.0.0", digest: "sha256:notes", source: "test", enabled: true, runsAs: ann }
    : undefined),
  manifest: () => Effect.sync(() => manifestOf(given.settings)),
  list: () => Effect.die(new Error("unexpected list")),
  create: () => Effect.die(new Error("unexpected create")),
  save: () => Effect.die(new Error("unexpected save")),
  remove: () => Effect.die(new Error("unexpected remove")),
  choices: () => Effect.die(new Error("unexpected choices")),
  saveChoices: () => Effect.die(new Error("unexpected saveChoices")),
})

export const prepareFeature = (given: World) => {
  const installations = installationsOf(given)
  const modules = [
    implement<SettingsPorts>()(input(PluginStorageContract, "storage"), () =>
      Effect.succeed({ instance: given.storage, capabilities: { [PluginStorageContract.id]: given.storage } })),
    implement<SettingsPorts>()(input(SecretStoreContract, "secret-store"), () =>
      Effect.succeed({ instance: given.secrets.store, capabilities: { [SecretStoreContract.id]: given.secrets.store } })),
    implement<SettingsPorts>()(input(InstallationsContract, "installations"), () =>
      Effect.succeed({ instance: installations, capabilities: { [InstallationsContract.id]: installations } })),
  ]
  const root = implement<SettingsPorts>()(rootDeclaration, (dependencies) =>
    Effect.succeed({ instance: dependencies, capabilities: {} }))
  return effectFor<SettingsPorts>().prepare({
    profileId: "extension-foundation/host/settings/test",
    modules: [...modules, group("extension-foundation/host/test", [settingsGroup, root])],
    roots: { feature: root },
  })
}

export const run = async <A, E>(given: World, program: (settings: PluginSettings) => Effect.Effect<A, E>): Promise<A> => {
  const result = await prepareFeature(given)
  if (result.status !== "prepared") {
    throw new Error(JSON.stringify(result))
  }
  return Effect.runPromise(
    Effect.provide(Effect.flatMap(Roots, ({ feature }) => program(feature.settings)), result.prepared.layer(Roots)),
  )
}
