import { installationOf } from "../../../src/features/installations/testing/installation.ts"
import { unusedInstallationSlots } from "../../../src/features/installations/testing/storage.ts"
import type { Manifest, ManifestSetting } from "@extension-foundation/core"
import { declareModule } from "@get-modular/assembly"
import { required } from "@get-modular/core"
import { effectFor, group, implement } from "@get-modular/effect"
import { Context, Effect } from "effect"
import type { InstallationCustody } from "../../../src/features/installations/contracts/custody.ts"
import type { Archive, Archived } from "../../../src/features/installations/contracts/archive.ts"
import type { InstallationSlot } from "../../../src/features/installations/contracts/selection.ts"
import type { PendingSwitch } from "../../../src/features/installations/contracts/selection.ts"
import type { Installations } from "../../../src/features/installations/contracts/installations.ts"
import type { PluginStorage } from "../../../src/features/installations/contracts/storage.ts"
import type { Subject } from "../../../src/features/installations/contracts/subject.ts"
import {
  ArchiveContract,
  InstallationCustodyContract,
  InstallationsContract,
  PluginSettingsContract,
  PluginStorageContract,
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

/** An in-memory neighbour of the storage of the application. */
export function createMemoryStorage(): PluginStorage {
  const records = new Map<string, { readonly revision: number; readonly text: string }>()
  const at = (kind: string, id: string): string => `${kind}|${id}`
  const found = (id: string, record: { readonly revision: number; readonly text: string }) =>
    ({ key: id, revision: record.revision, value: JSON.parse(record.text) })
  return {
    installationSlots: unusedInstallationSlots,
    read: async (kind, id) => {
      const record = records.get(at(kind, id))
      return record === undefined ? undefined : found(id, record)
    },
    list: async (kind, { from, to }) =>
      [...records]
        .map(([name, record]) => ({ kind: name.slice(0, name.indexOf("|")), id: name.slice(name.indexOf("|") + 1), record }))
        .filter((entry) => entry.kind === kind && entry.id >= from && entry.id < to)
        .map((entry) => found(entry.id, entry.record)),
    save: async ({ kind, key: id, value, expected }) => {
      const current = records.get(at(kind, id))
      if ((current?.revision ?? "absent") !== expected) return { saved: false }
      const revision = (current?.revision ?? 0) + 1
      records.set(at(kind, id), { revision, text: JSON.stringify(value) })
      return { saved: true, revision }
    },
    remove: async (kind, id, expected) =>
      records.get(at(kind, id))?.revision === expected && records.delete(at(kind, id)),
  }
}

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
      if (await inner.get(ref) !== undefined) refs.add(ref)
    },
    get: async (ref) => {
      fail("get")
      return await inner.get(ref)
    },
    remove: async (ref, completion) => {
      fail("remove")
      await inner.remove(ref, completion)
      refs.delete(ref)
    },
  }
  return { store, refs, failing }
}

const owner = { authority: "extension-foundation", path: ["host"] }
const provider = <const P extends Parameters<typeof declareModule>[0]["provides"]>(name: string, provides: P) =>
  declareModule({
    moduleId: `extension-foundation/host/${name}`,
    implementationId: `extension-foundation/host/${name}/memory`,
    owner,
    provides,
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
  readonly custody?: InstallationCustody
  settings: readonly ManifestSetting[]
  archived?: Archived
  slot?: InstallationSlot
  pending?: PendingSwitch
  installed: boolean
  installationId: string
  installationRevision: number
  readonly storage: PluginStorage
  readonly secrets: ReturnType<typeof trackedSecrets>
}

export const world = (settings: readonly ManifestSetting[], storage = createMemoryStorage()): World =>
  ({ settings, installed: true, installationId: "test-installation", installationRevision: 1, storage, secrets: trackedSecrets() })

const installationsOf = (given: World): Installations => ({
  pending: () => Effect.die("unexpected pending inventory"),
  observe: () => given.slot === undefined ? Effect.die("unexpected slot read") : Effect.succeed(given.slot), reserve: () => Effect.die("unused"), reserveAdmitted: () => Effect.die("unused"), resume: () => Effect.die("unused"),
  complete: () => Effect.die("unused"), completeAdmitted: () => Effect.die("unused"), outcome: () => Effect.die("unused"),
  get: (plugin) => Effect.sync(() => given.installed
    ? installationOf({ key: plugin, installationId: given.installationId, revision: given.installationRevision, ...(given.pending === undefined ? {} : { pending: given.pending }), digest: "sha256:notes", runsAs: ann })
    : undefined),
  manifest: () => Effect.sync(() => manifestOf(given.settings)),
  list: () => Effect.die(new Error("unexpected list")),
  create: () => Effect.die(new Error("unexpected create")),
  save: () => Effect.die(new Error("unexpected save")),
  remove: () => Effect.die(new Error("unexpected remove")),
  choices: () => Effect.die(new Error("unexpected choices")),
  saveChoices: () => Effect.die(new Error("unexpected saveChoices")),
})

export const identityCustody: InstallationCustody = {
  cleanupRejected: () => Effect.die("unexpected rejected cleanup in settings fixture"),
  requestCollection: () => { throw new Error("unexpected collection request") },
  collection: () => { throw new Error("unexpected collection observation") },
  collected: () => { throw new Error("unexpected collection acknowledgement") },
  share: (_key, use) => use, change: (_key, use) => use, admission: () => Symbol.for("test/settings"),
  holds: () => [], retain: () => Effect.void, claimStage: () => Effect.void, manifests: (_area, use) => use,
}

export const prepareFeature = (given: World) => {
  const installations = installationsOf(given)
  const storage = implement<SettingsPorts>()(provider("storage", [PluginStorageContract.provide()]), () =>
      Effect.succeed({ instance: given.storage, capabilities: { [PluginStorageContract.id]: given.storage } }))
  const secrets = implement<SettingsPorts>()(provider("secret-store", [SecretStoreContract.provide()]), () =>
      Effect.succeed({ instance: given.secrets.store, capabilities: { [SecretStoreContract.id]: given.secrets.store } }))
  const lookup = implement<SettingsPorts>()(provider("installations", [InstallationsContract.provide()]), () =>
      Effect.succeed({ instance: installations, capabilities: { [InstallationsContract.id]: installations } }))
  const custody = implement<SettingsPorts>()(provider("custody", [InstallationCustodyContract.provide()]), () =>
    Effect.succeed({ instance: {}, capabilities: { "extension-foundation/host/installation-custody": given.custody ?? identityCustody } }))
  const archive: Archive = {
    get: () => Effect.sync(() => given.archived), list: () => Effect.die("unused"), put: () => Effect.die("unused"),
    remove: () => Effect.die("unused"), beginDelete: () => Effect.die("unused"),
    collectManifests: () => Effect.die("unused"), saveManifest: () => Effect.die("unused"),
  }
  const archived = implement<SettingsPorts>()(provider("archive", [ArchiveContract.provide()]), () =>
    Effect.succeed({ instance: archive, capabilities: { "extension-foundation/host/archive": archive } }))
  const root = implement<SettingsPorts>()(rootDeclaration, (dependencies) =>
    Effect.succeed({ instance: dependencies, capabilities: {} }))
  return effectFor<SettingsPorts>().prepare({
    profileId: "extension-foundation/host/settings/test",
    modules: [storage, secrets, lookup, custody, archived, group("extension-foundation/host/test", [settingsGroup, root])],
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
