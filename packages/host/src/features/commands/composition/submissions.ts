import { Effect, Semaphore } from "effect"
import type { Fiber, Scope } from "effect"
import type { AcceptedSubmission } from "../application/ports/submission.ts"
import type { PluginKey, Subject } from "../application/ports/records.ts"
import type { CommandFailure } from "../contracts/commands.ts"
import type { ChangeAction, OperationStatus } from "../contracts/operation.ts"
import { sameRequester } from "../domain/operation.ts"

interface Intent { readonly key: PluginKey; readonly operation: string; readonly by: Subject; readonly installationId: string; readonly action: ChangeAction; readonly choice: string }
interface Started { readonly fiber: Fiber.Fiber<OperationStatus, CommandFailure>; readonly accepted: AcceptedSubmission }
interface Entry { readonly kind: "submission"; readonly original: Intent; readonly accepted: AcceptedSubmission; started?: Started }
export interface Submissions {
  readonly start: <A, E>(work: Effect.Effect<A, E>) => Effect.Effect<Fiber.Fiber<A, E>>
  readonly submit: (intent: Intent, work: (accepted: AcceptedSubmission) => Effect.Effect<OperationStatus, CommandFailure>) => Effect.Effect<Started>
  readonly pending: () => number
}

/** Tracks actual work in the existing commands Scope; S7 alone stores operation outcomes. */
export function submissionsIn(scope: Scope.Scope): Submissions {
  const active = new Set<Entry | { readonly kind: "work" }>(), lock = Semaphore.makeUnsafe(1)
  const start = <A, E>(work: Effect.Effect<A, E>, token: Entry | { readonly kind: "work" }) => Effect.uninterruptible(Effect.gen(function* () {
    active.add(token)
    return yield* Effect.forkIn(work.pipe(Effect.uninterruptible,
      Effect.ensuring(Effect.sync(() => { active.delete(token) }))), scope, { uninterruptible: true })
  }))
  return {
    start: (work) => start(work, { kind: "work" }),
    submit: (intent, work) => lock.withPermit(Effect.uninterruptible(Effect.gen(function* () {
      for (const entry of active) {if (entry.kind === "submission" && entry.original.operation === intent.operation &&
        entry.original.key.area === intent.key.area && entry.original.key.plugin === intent.key.plugin) {
        const saved = entry.original
        if (saved.installationId !== intent.installationId || saved.action !== intent.action || saved.choice !== intent.choice ||
          !sameRequester(saved.by, intent.by) || entry.started === undefined) {throw new Error("submission identity mismatch")}
        return entry.started
      }}
      const original = structuredClone(intent)
      let known = false, settled = false
      const accepted: AcceptedSubmission = {
        record: (fact) => {
          const { binding } = fact
          if (binding.operation !== original.operation || binding.action !== original.action || binding.choice !== original.choice ||
            fact.installationId !== original.installationId || !sameRequester(binding.by, original.by)) {throw new Error("submission identity mismatch")}
          known = true
        },
        known: () => known,
        settled: () => settled,
      }
      const entry: Entry = { kind: "submission", original, accepted }
      const fiber = yield* start(work(accepted).pipe(Effect.ensuring(Effect.sync(() => { settled = true }))), entry)
      return entry.started = { fiber, accepted }
    }))),
    pending: () => active.size,
  }
}
