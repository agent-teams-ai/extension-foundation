import { unusedInstallationSlots } from "../../../src/features/installations/testing/storage.ts"
import { declareModule } from "@get-modular/assembly"
import { required } from "@get-modular/core"
import { effectFor, group, implement } from "@get-modular/effect"
import { Context, Effect } from "effect"
import { GrantsContract, PluginStorageContract } from "../../../src/features/grants/composition/grants.contracts.ts"
import { grantsGroup } from "../../../src/features/grants/composition/grants.group.ts"
import type { GrantsPorts } from "../../../src/features/grants/composition/grants.module.ts"
import type { Grant, Grants } from "../../../src/features/grants/contracts/grants.ts"
import type { PluginStorage } from "../../../src/features/installations/index.ts"

/** Records in memory, as JSON text, with the revision rule of the storage contract. */
export const memoryStorage = (): PluginStorage => {
  const kept = new Map<string, { readonly revision: number; readonly text: string }>()
  const revisions = new Map<string, number>()
  const at = (kind: string, key: string) => `${kind} ${key}`
  const stored = (kind: string, key: string) => {
    const found = kept.get(at(kind, key))
    return found === undefined ? undefined : { key, revision: found.revision, value: JSON.parse(found.text) }
  }
  return {
    installationSlots: unusedInstallationSlots,
    read: async (kind, key) => stored(kind, key),
    list: async (kind, { from, to }) =>
      [...kept.keys()]
        .filter((name) => name.startsWith(`${kind} `))
        .map((name) => name.slice(kind.length + 1))
        .filter((key) => key >= from && key < to)
        .toSorted()
        .flatMap((key) => stored(kind, key) ?? []),
    save: async ({ kind, key, value, expected }) => {
      const current = kept.get(at(kind, key))
      if ((current?.revision ?? "absent") !== expected) {
        return { saved: false }
      }
      const revision = (revisions.get(at(kind, key)) ?? 0) + 1
      revisions.set(at(kind, key), revision)
      kept.set(at(kind, key), { revision, text: JSON.stringify(value) })
      return { saved: true, revision }
    },
    remove: async (kind, key, expected) => kept.get(at(kind, key))?.revision === expected && kept.delete(at(kind, key)),
  }
}

export const storageDeclaration = declareModule({
  moduleId: "extension-foundation/host/storage",
  implementationId: "extension-foundation/host/storage/memory",
  owner: { authority: "extension-foundation", path: ["host"] },
  provides: [PluginStorageContract.provide()],
  slots: [],
})

const rootDeclaration = declareModule({
  moduleId: "extension-foundation/host/test-root",
  implementationId: "extension-foundation/host/test-root/default",
  owner: { authority: "extension-foundation", path: ["host"] },
  provides: [],
  slots: [GrantsContract.slot("grants", required())],
})

export const prepareFeature = (provider: Effect.Effect<PluginStorage, Error>) => {
  const storage = implement<GrantsPorts>()(storageDeclaration, () =>
    Effect.map(provider, (value) => ({ instance: value, capabilities: { [PluginStorageContract.id]: value } })),
  )
  const root = implement<GrantsPorts>()(rootDeclaration, (dependencies) =>
    Effect.succeed({ instance: dependencies, capabilities: {} }),
  )
  return effectFor<GrantsPorts>().prepare({
    profileId: "extension-foundation/host/grants/test",
    modules: [storage, group("extension-foundation/host/test", [grantsGroup, root])],
    roots: { feature: root },
  })
}

export class Roots extends Context.Service<Roots, { readonly feature: { readonly grants: Grants } }>()("test/Roots") {}

/** Runs the program over a new grants module on the given storage. */
export const withGrants = async <A, E>(storage: PluginStorage, program: (grants: Grants) => Effect.Effect<A, E>): Promise<A> => {
  const result = await prepareFeature(Effect.succeed(storage))
  if (result.status !== "prepared") {
    throw new Error(JSON.stringify(result))
  }
  return Effect.runPromise(
    Effect.provide(Effect.flatMap(Roots, ({ feature }) => program(feature.grants)), result.prepared.layer(Roots)),
  )
}

export const key = { area: "team", plugin: "acme/notes" }

export const grant = (id: string, over: Partial<Grant> = {}): Grant => ({
  id,
  contribution: "acme/notes/sync",
  target: "app/issues.create",
  object: { type: "app/project", id: ["x"] },
  for: "person:alice",
  answer: "yes",
  lasts: "always",
  by: { kind: "person", id: "alice" },
  at: 1,
  ...over,
})
