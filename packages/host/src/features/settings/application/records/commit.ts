import { checkAdmission } from "./admission.ts"
import { Effect } from "effect"
import { entryOf } from "../../domain/values.ts"
import { applied } from "./changes.ts"
import type { Change, NewSecret } from "./changes.ts"
import { cleanupCapacity, cleanupQuietly, cleanupSnapshot, retire } from "./cleanup.ts"
import type { Owner } from "./cleanup.ts"
import { inSecrets, keyOf, saveRecord, writeRecord } from "./records.ts"
import { abandon, retirePendingSnapshot } from "./intent.ts"
import type { Loaded, Sources } from "./records.ts"

/** Intent capacity is reserved with the same CAS that excludes a competing save. No raw secret leaves the vault. */
const publishOwner = (
  sources: Sources,
  at: Owner & { readonly current: Loaded },
  changes: readonly Change[],
  entered: ReadonlyMap<string, NewSecret>,
) =>
  Effect.suspend(() => {
    const id = sources.newRef()
    const refs = [...entered.values()].map(({ ref }) => ref)
    const { pending: previous, ...rest } = at.current.record
    const retired = retire(rest, (previous?.refs ?? []).map((ref) => ({ ref, settled: false })))
    const reserved = { ...rest, retired, pending: { id, refs } }
    const conflict = () => Effect.fail(sources.failures.value(at.key.plugin, ["settings changed"]))
    if (retired.length + refs.length + Object.keys(rest.secrets).length > cleanupCapacity) {
      return Effect.fail(sources.failures.storage(new Error("secret cleanup capacity exhausted")))
    }
    sources.active.add(id)
    const work = Effect.gen(function* () {
      yield* checkAdmission(sources)
      const held = yield* writeRecord(sources, { key: keyOf(at.key, at.owner), revision: at.current.revision, record: reserved })
      if (!held.saved) {return yield* conflict()}
      for (const secret of entered.values()) {
        yield* checkAdmission(sources)
        yield* inSecrets(sources, "put", () => sources.secrets.put(secret.ref, secret.value))
      }
      const next = applied(reserved, changes, entered)
      const replaced = Object.entries(rest.secrets)
        .filter(([name, old]) => entryOf(next.secrets, name)?.ref !== old.ref)
        .map(([, old]) => ({ ref: old.ref, settled: true }))
      const { pending: _pending, ...published } = next
      const record = { ...published, retired: retire(next, replaced) }
      yield* checkAdmission(sources)
      if (!(yield* saveRecord(sources, { key: keyOf(at.key, at.owner), revision: held.revision, record }))) {
        return yield* conflict()
      }
    })
    const finish = abandon(sources, at, id).pipe(
      Effect.catchCause(() => Effect.logWarning("secret intent reconciliation remains pending")),
      Effect.andThen(cleanupQuietly(sources, at)),
    )
    return work.pipe(Effect.ensuring(finish), Effect.ensuring(Effect.sync(() => { sources.active.delete(id) })), Effect.uninterruptible)
  })

/** Validation precedes cleanup; only cleanup's own conditional revisions may advance the validated snapshot. */
export const commitOwner = (
  sources: Sources,
  at: Owner & { readonly current: Loaded },
  changes: readonly Change[],
  entered: ReadonlyMap<string, NewSecret>,
) =>
  retirePendingSnapshot(sources, at, at.current).pipe(
    Effect.flatMap((current) => cleanupSnapshot(sources, at, current)),
    Effect.flatMap((current) => publishOwner(sources, { ...at, current }, changes, entered)),
  )
