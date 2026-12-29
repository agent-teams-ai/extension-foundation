import type { AssetDelivery } from "../../src/features/connections/domain/asset.ts"
import { prepareVersionHost } from "../composition/version-application/graph.ts"
import assert from "node:assert/strict"
import { Clock, Context, Effect } from "effect"
import { TestClock } from "effect/testing"
import type { Manifest } from "@extension-foundation/core"
import { wire } from "../../src/features/commands/composition/wiring.ts"
import type { Dependencies, Wired } from "../../src/features/commands/composition/wiring.ts"
import type { Connections } from "../../src/features/connections/contracts/connections.ts"
import { createAreaState } from "../../src/features/commands/application/records/area-state.ts"
import type { AreaState } from "../../src/features/commands/application/records/area-state.ts"
import type { VersionApplicationInput, VersionPreparation } from "../../src/features/commands/application/ports/version-application.ts"
import { settle } from "../../src/features/commands/application/use-cases/settle.ts"
import type { Installation } from "../../src/features/installations/contracts/installations.ts"
import type { StateSets } from "../../src/features/installations/contracts/state-sets.ts"
import { nativeInputs, ann, archiveOf, data } from "./host-support.ts"
import { oneOwner } from "../../src/index.ts"

export const key = { area: "notes", plugin: "acme/a" }
class Roots extends Context.Service<Roots, { readonly probe: Dependencies; readonly connections: Connections<AssetDelivery> }>()("test/private-version-application/Roots") {}

export function versionWorld() {
  const given = data(), loaded = new Set<string>(), invoked: string[] = []
  const work = { slow: (): Promise<void> => Promise.resolve(), beforeObserve: (): Promise<void> => Promise.resolve(),
    beforeCompare: (_record: Parameters<typeof given.storage.installationSlots.compare>[0]): Promise<void> => Promise.resolve() }
  const storage = { ...given.storage, installationSlots: { ...given.storage.installationSlots,
    observe: async (...args: Parameters<typeof given.storage.installationSlots.observe>) => {
      await work.beforeObserve()
      return given.storage.installationSlots.observe(...args)
    }, compare: async (...args: Parameters<typeof given.storage.installationSlots.compare>) => {
      await work.beforeCompare(args[0])
      return given.storage.installationSlots.compare(...args)
    } } }
  const files = { put: async (contents: import("@extension-foundation/core").PackageContents) => { loaded.add(contents.digest) }, read: async () => { throw Object.assign(new Error("resource unavailable"), { code: "resource-unavailable" }) }, remove: async (digest: string) => { loaded.delete(digest) },
    load: async (digest: string) => {
      if (!loaded.has(digest)) throw new Error("artifact not stored")
      return { run: async (input: { readonly slow?: boolean }) => {
        invoked.push(digest)
        if (input.slow) await work.slow()
        return digest
      } }
    } }
  return { given: { ...given, files, storage }, loaded, invoked, work }
}
export type VersionWorld = ReturnType<typeof versionWorld>
export interface VersionFixture { readonly readStateSet: StateSets["read"]; readonly wired: Wired; readonly state: AreaState; readonly initial: Installation; readonly manifest: Manifest }
export async function withVersion<A, E>(world: VersionWorld, body: (fixture: VersionFixture) => Effect.Effect<A, E, TestClock.TestClock>, inactive = false): Promise<A> {
  const prepared = await prepareVersionHost()
  assert.equal(prepared.status, "prepared")
  if (prepared.status !== "prepared") throw new Error("Version Host did not compose")
  const { given } = world
  const inputs = {
    ...nativeInputs,
    storage: { "extension-foundation/host/storage": given.storage }, files: { "extension-foundation/host/files": given.files },
    capabilities: { "extension-foundation/host/application-capabilities": { list: () => [], run: async () => null } },
    events: { "extension-foundation/host/application-events": [] },
    sources: { "extension-foundation/host/package-sources": [{ name: "mem", read: async (source: string) => {
      const bytes = given.archives.get(source.slice(4))
      if (bytes === undefined) throw new Error("Unknown version artifact")
      return bytes
    } }] }, networkAllow: { "extension-foundation/host/network-allow": [] },
    rights: { "extension-foundation/host/rights": oneOwner(ann.id) },
    history: { "extension-foundation/host/plugin-history": given.history }, secrets: { "extension-foundation/host/secret-store": given.secrets },
  }
  const program = Effect.flatMap(Roots, ({ probe }) => Effect.gen(function* () {
    const wired = wire(probe), readStateSet = probe["state-sets"].read
    const opened = yield* wired.sources.packages.open("mem:acme/a", new AbortController().signal)
    yield* Effect.promise(() => wired.files.put(opened))
    const initial = yield* wired.installations.create({ key, version: opened.manifest.version, digest: opened.digest, source: "mem:acme/a", enabled: !inactive, runsAs: ann }, opened.manifest)
    const state = createAreaState(key.area, () => "unused-review")
    if (!inactive) yield* settle(wired, state)
    return yield* body({ wired, readStateSet, state, initial, manifest: opened.manifest }).pipe(Effect.ensuring(Effect.gen(function* () {
      yield* wired.neighbours.running.stop(key)
      yield* wired.neighbours.actions.close
    })))
  }))
  return Effect.runPromise(program.pipe(Effect.provide(prepared.prepared.layer(Roots, { inputs })), Effect.provide(TestClock.layer())))
}

export const reserveVersion = (fixture: VersionFixture, world: VersionWorld, current: Installation,
  change: { readonly operation: string; readonly version: string; readonly data: string; readonly action?: "update" | "rollback";
    readonly preparation: (target: { readonly manifest: Manifest; readonly digest: string; readonly set: string }) => VersionPreparation }) => Effect.gen(function* () {
  const { wired } = fixture
  const reference = `version-${change.operation}`
  world.given.archives.set(reference, archiveOf(key.plugin, { version: change.version }))
  const opened = yield* wired.sources.packages.open(`mem:${reference}`, new AbortController().signal)
  const slot = yield* wired.selection.observe(key)
  const generationId = wired.nextGeneration(slot)
  assert.ok(generationId)
  const { revision: _revision, pending: _pending, receipts: _receipts, generationSequence: _sequence, ...prior } = current
  const at = yield* Clock.currentTimeMillis
  const kept = { version: current.version, digest: current.digest, source: current.source, data: current.data, at }
  const selected = { ...prior, version: change.version, digest: opened.digest, source: `mem:${reference}`, data: change.data,
    generation: current.generation + 1, generationId, headRevision: `head:${change.operation}`, basis: "proposed",
    ...(change.action === "rollback" ? { later: kept } : { previous: kept }) }
  let admitted = 0
  const admit: VersionApplicationInput["admit"] = facts => Effect.sync(() => {
    assert.equal(facts.binding.by.id, ann.id)
    assert.equal(facts.binding.operation, change.operation)
    assert.equal(facts.installationId, current.installationId)
    assert.equal(facts.request.candidate.generationId, generationId)
    assert.ok(Object.isFrozen(facts))
    admitted += 1
  })
  const reservation = yield* wired.selection.reserveAdmitted(slot, {
    binding: { operation: change.operation, by: ann, action: change.action ?? "update", choice: "copy" }, installationId: current.installationId,
    basis: slot.basis, selection: selected,
    target: { version: change.version, digest: opened.digest, source: selected.source, data: change.data, at },
    request: { domainId: slot.domainId, attemptId: `attempt:${change.operation}`, basis: slot.basis,
      expectedHead: { generationId: current.generationId, revision: current.headRevision }, candidate: { generationId, closureId: opened.digest,
        contract: { id: "extension-foundation/plugin", revision: "1" }, profile: "cooperative-operation-v1" } },
  }, admit)
  const input: VersionApplicationInput = { reservation, current, targetManifest: opened.manifest,
    preparation: change.preparation({ manifest: opened.manifest, digest: opened.digest, set: change.data }),
    source: { source: selected.source, digest: opened.digest }, deadline: at + 60_000, admit, hostOpen: Effect.void,
    recheck: () => Effect.void, isCurrent: () => true, mode: current.enabled ? "live" : "inactive" }
  return { input, opened, admissions: () => admitted }
})
