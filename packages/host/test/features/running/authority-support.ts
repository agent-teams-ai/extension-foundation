import { selectionStore } from "../../../src/features/running/composition/selection-store.ts"
import { admissionFor } from "./admission-support.ts"
import assert from "node:assert/strict"
import { Context, Effect, Exit, Layer, Scope } from "effect"
import type { AuthorityContractFixture, AuthorityLawName } from "live-module-updates/testing"
import type { Json } from "@extension-foundation/core"
import type { CandidateDescription, PublicationRequest, PublicationResult } from "live-module-updates"
import { selectionAuthority } from "../../../src/features/running/adapters/authority.ts"
import { createMemoryStorage, createMemoryStorageBacking } from "../../../src/features/installations/testing/memory-storage.ts"
import { nextGenerationId } from "../../../src/features/installations/index.ts"
import type { Installation } from "../../../src/features/installations/contracts/installations.ts"
import { RevisionChanged, StorageFailed } from "../../../src/features/installations/contracts/errors.ts"
import { installation, key, manifest, prepareRunning, Roots, world } from "./support.ts"

/** A real installation module and conditional memory adapter; controls affect its canonical row. */
export async function authorityFixture(law: AuthorityLawName): Promise<AuthorityContractFixture> {
  const backing = createMemoryStorageBacking()
  const storage = createMemoryStorage(backing)
  const prepared = await prepareRunning(world({ storage }))
  assert.equal(prepared.status, "prepared")
  if (prepared.status !== "prepared") throw new Error("Authority fixture does not compose")
  const scope = Scope.makeUnsafe()
  try {
    const context = await Effect.runPromise(Layer.build(prepared.prepared.layer(Roots)).pipe(Effect.provideService(Scope.Scope, scope)))
    const run = Effect.runPromise
    const { installations } = Context.get(context, Roots)
    const initial = await run(installations.create(installation(), manifest()))
    let slot = await run(installations.observe(key()))
    const candidate = (offset: number): CandidateDescription => ({
      generationId: nextGenerationId({ domainId: slot.domainId, generationSequence: slot.generationSequence + offset })!,
      closureId: `sha256:law-${offset}`, contract: { id: "extension-foundation/plugin", revision: "1" }, profile: "cooperative-operation-v1",
    })
    const first = candidate(0)
    const second = candidate(1)
    let hold = false
    let lose = false
    let held = Promise.withResolvers<void>()
    const flights = new Set<Promise<PublicationResult>>()
    const completeAdmitted: typeof installations.completeAdmitted = (slot, result, admit) =>
      Effect.suspend(() => hold ? Effect.promise(() => held.promise) : Effect.void).pipe(
        Effect.andThen(installations.completeAdmitted(slot, result, admit)),
        Effect.flatMap(saved => { if (lose) { lose = false; return Effect.fail(new StorageFailed({ cause: "lost-acknowledgement" })) }; return Effect.succeed(saved) }),
      )
    const controlled = { ...installations, completeAdmitted }
    const adapter = selectionAuthority({ domainId: initial.domainId, initial, installations: selectionStore(controlled), context: Context.empty() })
    const reserve = async (request: PublicationRequest): Promise<boolean> => {
      slot = await run(installations.observe(key()))
      if (slot.receipts.some(one => one.request.attemptId === request.attemptId)) return true
      if (slot.pending !== undefined) return true
      const current = slot.installation
      assert.ok(current)
      const { revision: _revision, pending: _pending, receipts: _receipts, generationSequence: _sequence, ...previous } = current
      try {
        slot = await run(installations.reserveAdmitted(slot, {
          installationId: current.installationId, basis: request.basis, request,
          binding: { operation: request.attemptId, by: current.runsAs, action: "update", choice: "same" },
          selection: { ...previous, generation: current.generation + 1, generationId: request.candidate.generationId,
            digest: request.candidate.closureId, headRevision: `head:${request.attemptId}`, basis: "proposed" },
        }, admissionFor(current, request.attemptId)))
      } catch (error) { if (error instanceof RevisionChanged) return false; throw error }
      assert.ok(slot.pending?.selection)
      adapter.stage({ slot, admit: admissionFor(current, request.attemptId), next: { ...slot.pending.selection, revision: slot.revision, generationSequence: slot.generationSequence } })
      if (law === "canonical-publication") {
        // Exercise the actual conditional bookkeeping mutation used by a stage claim AFTER the old slot was captured.
        const rows = backing.kinds.get("installation")
        assert.ok(rows)
        const record = [...rows.entries()][0]
        assert.ok(record)
        const value = JSON.parse(record[1].text) as { readonly pending: Readonly<Record<string, Json>>; readonly [name: string]: Json }
        const session = await storage.installationSlots.session()
        const changed = await storage.installationSlots.compare({ key: record[0], owner: session.owner, condition: slot.condition,
          value: { ...value, pending: { ...value.pending, stageClaimed: true } } })
        assert.equal(changed.saved, true)
        if (changed.saved) assert.notEqual(changed.condition, slot.condition)
      }
      return true
    }
    const publish = async (request: PublicationRequest): Promise<PublicationResult> => {
      if (!(await reserve(request))) return { status: "refused", request, reason: "stale-intent" }
      const flight = Promise.resolve(adapter.authority.publish(request))
      flights.add(flight)
      void flight.finally(() => flights.delete(flight))
      return hold ? { status: "unknown" } : flight
    }
    const releasePublication = async () => {
      hold = false
      held.resolve()
      await Promise.all(flights)
    }
    const row = () => {
      const rows = backing.kinds.get("installation")
      assert.ok(rows)
      const entry = [...rows.entries()][0]
      assert.ok(entry)
      return { rows, at: entry[0], value: entry[1] }
    }
    let policyRevision = 0
    return {
      authority: { read: adapter.authority.read, publish, lookup: adapter.authority.lookup },
      candidate: first, successor: second,
      observeHead: () => {
        const selected = JSON.parse(row().value.text) as Installation
        return { generationId: selected.generationId, revision: selected.headRevision }
      },
      invalidateBasis: () => {
        // The test owns this exclusive memory profile. Change the real policy basis and its confirmed projection together.
        const stored = row()
        const selected = JSON.parse(stored.value.text) as Installation
        const basis = `policy:${++policyRevision}`
        const value = { ...selected, basis }
        const condition = `condition:policy:${policyRevision}`
        const revision = stored.value.revision + 1
        stored.rows.set(stored.at, { ...stored.value, revision, condition, text: JSON.stringify(value) })
        slot = { ...slot, basis, revision, condition, installation: { ...value, revision } }
        adapter.synchronize(slot)
      },
      holdPublication: () => { held = Promise.withResolvers<void>(); hold = true },
      loseAcknowledgement: () => { lose = true },
      releasePublication,
      dispose: async () => { await releasePublication(); await run(Scope.close(scope, Exit.void)) },
    }
  } catch (cause) {
    await Effect.runPromise(Scope.close(scope, Exit.void))
    throw cause
  }
}
