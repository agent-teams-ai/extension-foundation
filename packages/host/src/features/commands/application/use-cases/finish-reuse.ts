import { Effect } from "effect"
import type { Failure, Failures } from "../ports/failures.ts"
import type { Selection } from "../ports/records.ts"
import type { ArchiveCleanupPorts, RetainedArchive } from "../ports/retention.ts"
import type { ReuseSettings } from "../ports/reuse.ts"
import { sameArchive } from "../records/retention.ts"
import { reuseChoice } from "../records/reuse.ts"

export interface FinishingReuse {
  readonly selection: Selection
  readonly archive: Pick<ArchiveCleanupPorts["archive"], "get" | "remove">
  readonly permissions: { readonly settings: ReuseSettings }
  readonly failures: Pick<Failures, "revision">
}

/** The consumed archive and original canonical receipt are the cleanup obligation; data stays in previous. */
export function finishReuse(deps: FinishingReuse, expected: RetainedArchive): Effect.Effect<boolean, Failure> {
  return Effect.gen(function* () {
    const slot = yield* deps.selection.observe(expected.key), selected = slot.installation
    if (selected === undefined || selected.installationId === expected.installationId) {return false}
    const actual = yield* deps.archive.get(expected.key)
    if (actual === undefined) {return true}
    const matches = () => selected.previous?.digest === expected.digest && selected.previous.data === expected.data && selected.previous.source === expected.source &&
      selected.previous.version === expected.version && selected.previous.at === expected.removedAt && actual.revision === expected.revision && actual.deleting === undefined && sameArchive(actual, expected)
    const receipt = slot.receipts.find(one => one.status === "committed" && one.binding.action === "install" && one.binding.choice === reuseChoice(expected) &&
      one.installationId === selected.installationId && one.head?.generationId === selected.generationId && one.head.revision === selected.headRevision)
    if (!matches() || receipt === undefined || slot.pending !== undefined) {return yield* Effect.fail(deps.failures.revision(expected.key.plugin))}
    yield* deps.permissions.settings.retire(expected.key, { installationId: expected.installationId, what: "all" })
    const fresh = yield* deps.selection.observe(expected.key), archive = yield* deps.archive.get(expected.key)
    if (fresh.installation?.installationId !== selected.installationId || fresh.installation.generationId !== selected.generationId ||
      fresh.installation.headRevision !== selected.headRevision || fresh.pending !== undefined || archive?.revision !== expected.revision ||
      archive.deleting !== undefined || !sameArchive(archive, expected)) {return yield* Effect.fail(deps.failures.revision(expected.key.plugin))}
    yield* deps.archive.remove(expected.key, expected.installationId, expected.revision)
    return true
  })
}
