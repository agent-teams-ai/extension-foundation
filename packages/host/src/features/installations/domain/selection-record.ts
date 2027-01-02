import { canonicalJson } from "@extension-foundation/core"
import type { Json } from "@extension-foundation/core"
import { Type } from "typebox"
import type { Static } from "typebox"
import { Value } from "typebox/value"
import { jsonCopy } from "./json.ts"

const closed = { additionalProperties: false }
const id = Type.String({ minLength: 1, maxLength: 1024 })
const instant = Type.Integer({ minimum: 0, maximum: Number.MAX_SAFE_INTEGER })
export const subjectRecord = Type.Object({
  kind: Type.Union([Type.Literal("person"), Type.Literal("agent"), Type.Literal("service")]),
  id, for: Type.Optional(id),
}, closed)
export const headRecord = Type.Object({ generationId: id, revision: id }, closed)
export const keptRecord = Type.Object({ version: id, digest: id, source: id, data: id, at: instant }, closed)
export const requestRecord = Type.Object({
  domainId: id, attemptId: id, basis: id, expectedHead: Type.Optional(headRecord),
  candidate: Type.Object({
    generationId: id, closureId: id,
    contract: Type.Object({ id, revision: id }, closed), profile: Type.Literal("cooperative-operation-v1"),
  }, closed),
}, closed)
const binding = Type.Object({
  operation: id, by: subjectRecord,
  action: Type.Union([Type.Literal("install"), Type.Literal("update"), Type.Literal("rollback"), Type.Literal("remove")]),
  choice: Type.String({ maxLength: 1024 }), acceptedAt: instant, expiresAt: instant,
}, closed)
export const selectionProposalRecord = Type.Object({
  domainId: id, key: Type.Object({ area: id, plugin: id }, closed), version: id, digest: id, source: id,
  enabled: Type.Boolean(), runsAs: subjectRecord, installationId: id, generationId: id,
  headRevision: id, basis: id, generation: Type.Integer({ minimum: 1, maximum: Number.MAX_SAFE_INTEGER }),
  data: id, previous: Type.Optional(keptRecord), later: Type.Optional(keptRecord),
}, closed)
export const pendingRecord = Type.Object({
  binding, installationId: id, stageClaimed: Type.Optional(Type.Literal(true)), payload: Type.String({ pattern: "^[a-f0-9]{64}$" }), successorBasis: id, request: requestRecord, owner: id, basis: id, target: Type.Optional(keptRecord), selection: Type.Optional(selectionProposalRecord),
}, closed)
const common = { binding, installationId: id, payload: Type.String({ pattern: "^[a-f0-9]{64}$" }), request: requestRecord, previousHead: Type.Optional(headRecord) }
export const receiptRecord = Type.Union([
  Type.Object({ ...common, status: Type.Literal("committed"), head: Type.Optional(headRecord) }, closed),
  Type.Object({ ...common, status: Type.Literal("rejected"), reason: id }, closed),
])
export const cleanupRecord = Type.Object({ attemptId: id, installationId: id, data: id, digest: id }, closed)
export const custodyRecord = {
  cleanup: Type.Optional(Type.Array(cleanupRecord, { maxItems: 1000 })),
  generationSequence: Type.Integer({ minimum: 0, maximum: Number.MAX_SAFE_INTEGER }),
  pending: Type.Optional(pendingRecord), receipts: Type.Optional(Type.Array(receiptRecord, { maxItems: 1000 })),
}
const vacant = Type.Object({
  domainId: id, key: Type.Object({ area: id, plugin: id }, closed), vacant: Type.Literal(true), basis: id, ...custodyRecord,
}, closed)
export type VacantRecord = Static<typeof vacant>
type Pending = Static<typeof pendingRecord>
type Receipt = Static<typeof receiptRecord>
type Custody = { readonly cleanup?: readonly Static<typeof cleanupRecord>[]; readonly pending?: Pending; readonly receipts?: readonly Receipt[] }

/** Capacity includes the pending result's reserved terminal space and the complete slot envelope. */
export const selectionLimits = Object.freeze({ replayMs: 86_400_000, outcomes: 1000, requestBytes: 16_384, slotBytes: 1_048_576 })
export const jsonBytes = (value: unknown): number => new TextEncoder().encode(JSON.stringify(value)).byteLength
const same = (left: unknown, right: unknown): boolean => canonicalJson(jsonCopy(left ?? null)) === canonicalJson(jsonCopy(right ?? null))

const validPending = (entry: Pending, b: Pending["binding"], request: Pending["request"]): boolean => {
  const proposal = entry.selection
  if (entry.basis !== request.basis || entry.successorBasis === entry.basis) {
    return false
  }
  if (b.action === "remove") {
    return proposal === undefined
  }
  return proposal !== undefined && proposal.installationId === entry.installationId &&
    proposal.basis === entry.successorBasis && proposal.generationId === request.candidate.generationId && proposal.headRevision !== request.expectedHead?.revision &&
    (entry.target === undefined || same(
      [proposal.version, proposal.digest, proposal.source, proposal.data],
      [entry.target.version, entry.target.digest, entry.target.source, entry.target.data]))
}

export function validCustody(value: Custody): boolean {
  if (new Set(value.cleanup?.map(one => one.attemptId)).size !== (value.cleanup?.length ?? 0) || new Set(value.cleanup?.map(one => one.data)).size !== (value.cleanup?.length ?? 0)) {
    return false
  }
  const all = [...(value.receipts ?? []), ...(value.pending === undefined ? [] : [value.pending])]
  if (all.length > selectionLimits.outcomes || jsonBytes(value) > selectionLimits.slotBytes) {
    return false
  }
  if (new Set(all.map((entry) => entry.request.attemptId)).size !== all.length) {
    return false
  }
  if (new Set(all.map((entry) => entry.binding.operation)).size !== all.length) {
    return false
  }
  return all.every((entry) => {
    const { binding: b, request } = entry
    if (b.expiresAt - b.acceptedAt !== selectionLimits.replayMs || jsonBytes(request) > selectionLimits.requestBytes) {
      return false
    }
    if (b.action === "install" ? request.expectedHead !== undefined : request.expectedHead === undefined) {
      return false
    }
    if ("owner" in entry) {
      return validPending(entry, b, request)
    }
    if (!same(entry.previousHead, request.expectedHead)) {
      return false
    }
    if (entry.status === "rejected") {
      return true
    }
    if (b.action === "remove") {
      return entry.head === undefined
    }
    return entry.head !== undefined && entry.head.generationId === request.candidate.generationId &&
      entry.head.revision !== request.expectedHead?.revision
  })
}

export const parseVacant = (value: Json): VacantRecord | undefined =>
  Value.Check(vacant, value) && validCustody(value) ? value : undefined

export const sameSelectionFact = (left: unknown, right: unknown): boolean =>
  same(left, right)
