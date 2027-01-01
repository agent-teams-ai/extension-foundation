import assert from "node:assert/strict"
import { declareModule } from "@get-modular/assembly"
import { required } from "@get-modular/core"
import { effectFor, implement } from "@get-modular/effect"
import { Context, Effect, Exit } from "effect"
import { TestClock } from "effect/testing"
import type { Json, Manifest, ManifestState } from "@extension-foundation/core"
import type { StateRecord, StateSets, StateSetWriter } from "../../../src/features/installations/contracts/state-sets.ts"
import type { PluginFiles } from "../../../src/features/plugin-instance/contracts/files.ts"
import { StorageFailed } from "../../../src/features/installations/contracts/errors.ts"
import { PluginFilesContract, StateSetsContract, VersionChangesContract } from "../../../src/features/version-changes/composition/version-changes.contracts.ts"
import type { VersionChangesPorts } from "../../../src/features/version-changes/composition/version-changes.contracts.ts"
import { versionChangesGroup } from "../../../src/features/version-changes/composition/version-changes.group.ts"
import type { VersionChanges } from "../../../src/features/version-changes/contracts/version-changes.ts"

export const key = { area: "team", plugin: "acme/board" }
export const state = (over: Partial<ManifestState> = {}): ManifestState => ({ id: "acme/board/rows", key: { type: "integer" }, value: { type: "number" }, initial: 0, for: "person", keep: "always", allow: [], ...over })
export const manifest = (...state: ManifestState[]): Manifest => ({ format: 1, id: key.plugin, version: "1.0.0", title: "Board", builtWith: "0.0.0", contributes: [], needs: [], opens: { operations: [], places: [], items: [], events: [] }, requires: [], state, settings: [], environment: [], files: [] })
export const data = (set: string, ...states: ManifestState[]) => ({ set, digest: set, manifest: manifest(...states) })
export const row = (n: number, value: Json = n, over: Partial<StateRecord> = {}): StateRecord => ({ state: state().id, owner: `person:${["ann", "bob", "cat"][n % 3]}`, item: String(n), activity: `activity-${n}`, value, ...over })
export const step = (name: string, oneWay?: true) => ({ name, file: `steps/${name}.js`, ...(oneWay ? { oneWay } : {}) })
const id = (row: StateRecord) => JSON.stringify([row.state, row.owner, row.item])

/** No publication exists in this fake. D2 owns real reservation and uncertain-cleanup conformance. */
export function world() {
  const sets = new Map<string, Map<string, StateRecord>>()
  const modules = new Map<string, unknown>()
  const seen = { stages: 0, loads: [] as string[], writes: 0, open: 0, maximum: 0, active: 0,
    beforeWrite: (_record: StateRecord): Effect.Effect<void, StorageFailed> => Effect.void,
    beforeStage: (): Effect.Effect<void, StorageFailed> => Effect.void,
    cleanupFails: false, readFails: false }
  const records = (set: string): readonly StateRecord[] => [...(sets.get(set)?.values() ?? [])]
  const store = (set: string, rows: readonly StateRecord[]) => sets.set(set, new Map(rows.map((row) => [id(row), row])))
  const storage: StateSets = {
    pendingCleanup: () => Effect.die("unexpected cleanup inventory in migration fixture"),
    cleanupRejected: () => Effect.die("unexpected rejected cleanup in migration fixture"),
    retain: () => Effect.void,
    read: (_key, set, state) => Effect.suspend(() => seen.readFails ? Effect.fail(new StorageFailed({ cause: "read" }))
      : Effect.succeed(records(set).filter((row) => state === undefined || row.state === state))),
    keepOnly: (_key, keep) => Effect.sync(() => { for (const set of sets.keys()) if (!keep.includes(set)) sets.delete(set) }),
    stage: (request, use) => Effect.gen(function* () {
      if (sets.has(request.set)) return yield* Effect.fail(new StorageFailed({ cause: "target already owned" }))
      yield* seen.beforeStage()
      seen.stages++; seen.open++
      store(request.set, [])
      let open = true
      const writer: StateSetWriter = { write: (record) => Effect.suspend(() => {
        if (!open) return Effect.fail(new StorageFailed({ cause: "writer closed" }))
        return Effect.gen(function* () {
          seen.active++; seen.maximum = Math.max(seen.maximum, seen.active)
          yield* seen.beforeWrite(record)
          const target = sets.get(request.set)
          if (target === undefined) return yield* Effect.fail(new StorageFailed({ cause: "staging lost" }))
          target.set(id(record), record); seen.writes++
        }).pipe(Effect.ensuring(Effect.sync(() => { seen.active-- })))
      }) }
      return yield* use(writer).pipe(Effect.onExit((exit) => Effect.sync(() => {
        open = false; seen.open--
        if (Exit.isFailure(exit) && !seen.cleanupFails) sets.delete(request.set)
      })))
    }),
  }
  const files: PluginFiles = { put: async () => {}, read: async () => { throw Object.assign(new Error("resource unavailable"), { code: "resource-unavailable" }) }, remove: async () => {}, load: async (digest, path) => {
    seen.loads.push(`${digest}/${path}`)
    const value = modules.get(`${digest}/${path}`)
    if (value === undefined) throw new Error("no module")
    return value
  } }
  return { sets, records, store, modules, storage, files, seen }
}
export type World = ReturnType<typeof world>
const owner = { authority: "extension-foundation", path: ["host"] }
const setsDeclaration = declareModule({ moduleId: "extension-foundation/host/state-sets", implementationId: "extension-foundation/host/state-sets/memory", owner, provides: [StateSetsContract.provide()], slots: [] })
const filesDeclaration = declareModule({ moduleId: "extension-foundation/host/files", implementationId: "extension-foundation/host/files/memory", owner, provides: [PluginFilesContract.provide()], slots: [] })
const rootDeclaration = declareModule({ moduleId: "extension-foundation/host/version-test", implementationId: "extension-foundation/host/version-test/root", owner, provides: [], slots: [VersionChangesContract.slot("changes", required())] })
export class Roots extends Context.Service<Roots, { readonly feature: { readonly changes: VersionChanges } }>()("test/version-changes/Roots") {}
export const prepareFeature = (given: World, acquire: Effect.Effect<void, Error> = Effect.void) => {
  const sets = implement<VersionChangesPorts>()(setsDeclaration, () => Effect.map(acquire, () => ({ instance: given.storage, capabilities: { "extension-foundation/host/state-sets": given.storage } })))
  const files = implement<VersionChangesPorts>()(filesDeclaration, () => Effect.succeed({ instance: given.files, capabilities: { "extension-foundation/host/files": given.files } }))
  const root = implement<VersionChangesPorts>()(rootDeclaration, (dependencies) => Effect.succeed({ instance: dependencies, capabilities: {} }))
  return effectFor<VersionChangesPorts>().prepare({ profileId: "extension-foundation/host/version-changes/test", modules: [sets, files, versionChangesGroup, root], roots: { feature: root } })
}
export async function withChanges<A, E>(given: World, use: (changes: VersionChanges) => Effect.Effect<A, E>): Promise<A> {
  const result = await prepareFeature(given)
  assert.equal(result.status, "prepared")
  if (result.status !== "prepared") throw new Error("module did not compose")
  return Effect.runPromise(Effect.scoped(Effect.flatMap(Roots, ({ feature }) => use(feature.changes)).pipe(
    Effect.provide(result.prepared.layer(Roots)), Effect.provide(TestClock.layer()),
  )))
}
