import { Effect } from "effect"
import { RevisionChanged, StorageFailed } from "../../../src/features/installations/contracts/errors.ts"
import type { PendingSwitch } from "../../../src/features/commands/application/ports/records.ts"
import type { ArchiveMaintenancePorts, RetainedArchive, RetentionPorts, RetentionSlot, RemovalIntent } from "../../../src/features/commands/application/ports/retention.ts"
import { removalChoice } from "../../../src/features/commands/application/records/retention.ts"
import { installationOf } from "../../../src/features/installations/testing/installation.ts"

export const fixture = (mode: "keep" | "delete" = "keep", expiresAt?: number) => {
  const installed = installationOf()
  const archive: RetainedArchive = { key: installed.key, installationId: installed.installationId, revision: 0,
    version: installed.version, digest: installed.digest, source: installed.source, data: installed.data,
    generation: installed.generation, removedAt: 0, ...(mode === "delete" ? { expiresAt: 0 } : expiresAt === undefined ? {} : { expiresAt }) }
  const choice = removalChoice(archive, mode)
  const pending: PendingSwitch = {
    binding: { operation: "operation:remove", action: "remove", choice, by: installed.runsAs, acceptedAt: 0, expiresAt: 86_400_000 },
    request: { domainId: installed.domainId, attemptId: "attempt:remove", basis: installed.basis,
      expectedHead: { generationId: installed.generationId, revision: installed.headRevision },
      candidate: { generationId: "next", closureId: "closure", contract: { id: "plugin", revision: "1" }, profile: "cooperative-operation-v1" } },
    installationId: installed.installationId, owner: "owner", basis: installed.basis, successorBasis: "successor", payload: "a".repeat(64),
  }
  const slot: RetentionSlot = { key: installed.key, domainId: installed.domainId, generationSequence: 2,
    revision: 2, condition: "condition", basis: installed.basis, installation: installed, pending, receipts: [] }
  const intent: RemovalIntent = { slot: structuredClone(slot), archive, mode, choice }
  const world: {
    slot: RetentionSlot; archive: RetainedArchive | undefined; calls: string[]; settled: boolean; failSettings: boolean
    failCollect: boolean; failList: boolean; denied: boolean; revokeAfterRetire: boolean; data: boolean; settings: boolean
  } = { slot, archive: undefined, calls: [], settled: true, failSettings: false, failCollect: false, failList: false,
    denied: false, revokeAfterRetire: false, data: true, settings: true }
  const revision = () => new RevisionChanged({ target: installed.key.plugin })
  const failure = () => new StorageFailed({ cause: { code: "test-storage" } })
  const ports: RetentionPorts & Pick<ArchiveMaintenancePorts, "change" | "finishReuse"> = {
    finishReuse: () => Effect.succeed(false),
    change: (work) => work,
    newOperation: () => "maintenance-operation",
    failures: { revision: () => revision(), storage: cause => new StorageFailed({ cause }) },
    authorize: () => world.denied ? Effect.fail(revision()) : Effect.void,
    selections: {
      observe: () => Effect.sync(() => structuredClone(world.slot)),
      complete: (_slot, { receipt }) => Effect.sync(() => {
        world.calls.push("select-vacant")
        const { installation: _installed, pending: _pending, ...rest } = world.slot
        world.slot = { ...rest, basis: pending.successorBasis, revision: world.slot.revision + 1, receipts: [...rest.receipts, receipt] }
        return structuredClone(world.slot)
      }),
    },
    archive: {
      beginDelete: (_key, request) => Effect.suspend(() => {
        const current = world.archive
        if (current === undefined || current.installationId !== request.installationId ||
          (current.deleting === undefined ? current.revision !== request.revision :
            JSON.stringify(current.deleting) !== JSON.stringify(request.intent))) return Effect.fail(revision())
        return Effect.sync(() => {
          if (current.deleting === undefined) {
            world.calls.push("mark-deletion")
            world.archive = { ...current, revision: current.revision + 1, deleting: { ...request.intent } }
          }
          return structuredClone(world.archive!)
        })
      }),
      get: () => Effect.sync(() => world.archive === undefined ? undefined : structuredClone(world.archive)),
      list: () => world.failList ? Effect.fail(failure()) : Effect.succeed(world.archive === undefined ? [] : [structuredClone(world.archive)]),
      put: value => Effect.sync(() => { world.calls.push("protect-archive"); world.archive = { ...structuredClone(value), revision: 1 } }),
      remove: (_key, installationId, revision) => Effect.suspend(() => {
        if (world.archive?.installationId !== installationId || world.archive.revision !== revision) return Effect.fail(failure())
        return Effect.sync(() => { world.calls.push("remove-archive"); world.archive = undefined })
      }),
      collectManifests: () => {
        world.calls.push("collect-manifests")
        return world.failCollect ? Effect.fail(failure()) : Effect.void
      },
    },
    retireWork: () => Effect.sync(() => {
      world.calls.push("retire-work")
      if (world.revokeAfterRetire) world.denied = true
      return { complete: world.settled, settled: world.settled, debts: [] }
    }),
    questions: { removeAll: () => Effect.sync(() => { world.calls.push("retire-questions") }) },
    grants: { removeAll: () => Effect.sync(() => { world.calls.push("retire-grants") }) },
    settings: { retire: (_key, request) => Effect.suspend((): Effect.Effect<void, RevisionChanged | StorageFailed> => {
      world.calls.push(`settings:${request.what}`)
      if (request.installationId !== installed.installationId) return Effect.fail(revision())
      if (world.failSettings) return Effect.fail(failure())
      return Effect.sync(() => { if (request.what === "all") world.settings = false })
    }) },
    data: { removeAll: (_key, approval) => Effect.suspend(() => {
      if (approval.installationId !== world.archive?.installationId || approval.archiveRevision !== world.archive.revision) return Effect.fail(revision())
      return Effect.sync(() => { world.calls.push("remove-data"); world.data = false })
    }) },
  }
  return { world, ports, intent }
}
