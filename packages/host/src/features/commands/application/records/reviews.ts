import { canonicalJson } from "@extension-foundation/core"
import type { Json } from "@extension-foundation/core"
import { sameRequester } from "../../domain/operation.ts"
import type { ChoiceSnapshot } from "../../domain/choice-snapshot.ts"
import type { ChangeAction, Requester } from "../../domain/operation.ts"

export interface ReviewScope {
  readonly area: string; readonly plugin: string; readonly by: Requester; readonly connection?: string
}
export interface ReviewedChange extends ReviewScope {
  readonly action: ChangeAction | "choose"
  readonly choiceSnapshot?: ChoiceSnapshot
  /** Complete immutable review facts: lifetime/absence, heads, digests, data and permission impact. */
  readonly facts: Json
  readonly choices: readonly string[]
}
export interface ReviewReference { readonly preview: string; readonly operation: string; readonly expiresAt: number }
interface Review extends ReviewReference { readonly change: ReviewedChange; choice?: string }
type Refusal = { readonly ok: false; readonly code: "review-capacity" | "invalid-review" | "stale-review" | "review-mismatch" }

const prune = (entries: Map<string, Review>, now: number): void => {
    for (const [id, review] of entries) {if (now >= review.expiresAt) {entries.delete(id)}}
  }

const read = (entries: Map<string, Review>, preview: string, source: Omit<ReviewScope, "plugin"> & { readonly plugin?: string }, now: number): Review | Refusal => {
    prune(entries, now)
    const record = entries.get(preview)
    if (record === undefined) {return { ok: false, code: "stale-review" }}
    const saved = record.change
    if (saved.area !== source.area || (source.plugin !== undefined && saved.plugin !== source.plugin) || saved.connection !== source.connection ||
      !sameRequester(saved.by, source.by)) {return { ok: false, code: "review-mismatch" }}
    return record
  }

/** One area's ephemeral consent records. Accepted operations belong exclusively to the S7 slot. */
export function createReviews(newId: () => string) {
  const entries = new Map<string, Review>()
  const issue = (change: ReviewedChange, now: number, expiresAt: number): ReviewReference | Refusal => {
    prune(entries, now)
    if (canonicalJson(change.facts).length > 65_536 || change.choices.length > 16 || change.choices.length === 0 || new Set(change.choices).size !== change.choices.length ||
      !Number.isSafeInteger(expiresAt) || expiresAt <= now) {return { ok: false, code: "invalid-review" }}
    if (entries.size >= 256) {return { ok: false, code: "review-capacity" }}
    const preview = newId(), operation = newId()
    if (preview === operation || entries.has(preview) || [...entries.values()].some((entry) => entry.operation === operation)) {
      return { ok: false, code: "invalid-review" }
    }
    const reference = { preview, operation, expiresAt }
    entries.set(preview, { ...reference, change: structuredClone(change) })
    return reference
  }
  return {
    issue,
    inspect: (preview: string, source: Omit<ReviewScope, "plugin">, now: number) => {
      const record = read(entries, preview, source, now)
      return "ok" in record ? record : { ok: true as const, operation: record.operation,
        change: structuredClone(record.change), expiresAt: record.expiresAt }
    },
    /** Only Host-recomputed facts enter here; page-supplied bodies are never compared as authority. */
    claim: (preview: string, request: { readonly source: ReviewScope; readonly action: ChangeAction | "choose";
      readonly choice: string; readonly facts: Json }, now: number) => {
      const record = read(entries, preview, request.source, now)
      if ("ok" in record) {return record}
      if (record.change.action !== request.action || !record.change.choices.includes(request.choice) ||
        canonicalJson(record.change.facts) !== canonicalJson(request.facts) ||
        (record.choice !== undefined && record.choice !== request.choice)) {
        return { ok: false, code: "review-mismatch" } satisfies Refusal
      }
      const replayed = record.choice !== undefined
      record.choice = request.choice
      return { ok: true as const, operation: record.operation, choice: request.choice,
        change: structuredClone(record.change), replayed }
    },
    disconnect: (connection: string) => {
      for (const [id, record] of entries) {if (record.change.connection === connection) {entries.delete(id)}}
    },
    clear: () => { entries.clear() },
  }
}
