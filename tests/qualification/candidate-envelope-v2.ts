import {
  contributionLimits,
  matchContributions,
  type CompatibilityFailure,
  type OwnerContract,
} from "@extension-foundation/core";

/** TEST-only adapter. It admits metadata; it does not implement the operations. */
export type CandidateOperation = "add" | "observe" | "decorate" | "replace";
export interface CandidateEnvelope<Payload = unknown> {
  readonly schemaVersion: 2;
  readonly id: string;
  readonly extensionPoint: { readonly id: string; readonly revision: number };
  readonly contract: { readonly id: string; readonly revision: number };
  readonly operation: CandidateOperation;
  readonly required: boolean;
  readonly payload: Payload;
}
export interface FixturePoint<Payload> {
  readonly id: string;
  readonly revision: number;
  readonly operations: readonly CandidateOperation[];
  readonly contracts: readonly OwnerContract<Payload>[];
}
type Failure = CompatibilityFailure | "invalid-json" | "encoded-byte-limit" |
  "invalid-candidate-envelope" | "invalid-fixture-points" | "unknown-required-point" |
  "unsupported-required-point-revision" | "unsupported-point-operation";
interface Omission {
  readonly id: string;
  readonly reason: "unknown-point" | "unsupported-point-revision" |
    "unknown-contract" | "unsupported-revision";
}
export type CandidateDecision<Payload> =
  | { readonly ok: false; readonly reason: Failure }
  | { readonly ok: true; readonly selected: readonly CandidateEnvelope<Payload>[];
      readonly omitted: readonly Omission[] };

// This TEST Host bounds its transport independently of the core metadata budget.
// A production decoder owns its admitted byte limit; this is not a public cap.
export const fixtureEncodedByteLimit = 65_536;
const refuse = (reason: Failure): CandidateDecision<never> => Object.freeze({ ok: false, reason });
const record = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/**
 * The input is encoded JSON, never an object constructed by plugin code. The
 * trusted schema predicate runs inside the public matcher, after its complete
 * inert snapshot. The wrapper consumes some of the existing metadata budget:
 * this fixture is deliberately conservative, not a new public v2 limit.
 * No loader, grant, provider selection, lifecycle or effect owner is introduced.
 */
export function qualifyCandidate<Payload>(
  encoded: string,
  validateEnvelope: (value: unknown) => value is CandidateEnvelope,
  points: readonly FixturePoint<Payload>[],
): CandidateDecision<Payload> {
  if (typeof encoded !== "string") return refuse("invalid-json");
  if (Buffer.byteLength(encoded, "utf8") > fixtureEncodedByteLimit) return refuse("encoded-byte-limit");
  let decoded: unknown;
  try { decoded = JSON.parse(encoded); }
  catch { return refuse("invalid-json"); }
  if (!Array.isArray(decoded) || decoded.length === 0 || decoded.length > contributionLimits.contributions) {
    return refuse("invalid-contribution-carrier");
  }

  // Capture trusted owner configuration before any schema/payload predicate runs.
  const pointTable = new Map<string, FixturePoint<Payload>>();
  for (const point of points) {
    if (pointTable.has(point.id)) return refuse("invalid-fixture-points");
    pointTable.set(point.id, Object.freeze({
      id: point.id,
      revision: point.revision,
      operations: Object.freeze([...point.operations]),
      contracts: Object.freeze(point.contracts.map(({ id, revision, validate }) =>
        Object.freeze({ id, revision, validate }))),
    }));
  }
  const snapshot = matchContributions(decoded.map((value: unknown) => ({
    id: record(value) ? value.id : undefined,
    contract: "fixture/candidate-envelope",
    revision: 1,
    required: true,
    payload: value,
  })), [{ id: "fixture/candidate-envelope", revision: 1, validate: validateEnvelope }]);
  if (!snapshot.ok) {
    return refuse(snapshot.reason === "invalid-contribution-payload" ?
      "invalid-candidate-envelope" : snapshot.reason);
  }

  const omissions = new Map<string, Omission>();
  const bound: { readonly entry: CandidateEnvelope; readonly point: FixturePoint<Payload> }[] = [];
  // Validate the complete target/mode mapping before invoking any payload owner.
  for (const { payload: entry } of snapshot.selected) {
    const point = pointTable.get(entry.extensionPoint.id);
    if (!point || point.revision !== entry.extensionPoint.revision) {
      if (entry.required) return refuse(point ? "unsupported-required-point-revision" : "unknown-required-point");
      omissions.set(entry.id, Object.freeze({ id: entry.id,
        reason: point ? "unsupported-point-revision" : "unknown-point" }));
      continue;
    }
    if (!point.operations.includes(entry.operation)) return refuse("unsupported-point-operation");
    bound.push({ entry, point });
  }

  const selected: CandidateEnvelope<Payload>[] = [];
  for (const { entry, point } of bound) {
    const matched = matchContributions([{
      id: entry.id, contract: entry.contract.id, revision: entry.contract.revision,
      required: entry.required, payload: entry.payload,
    }], point.contracts);
    if (!matched.ok) return refuse(matched.reason);
    for (const omitted of matched.omitted) {
      omissions.set(omitted.id, Object.freeze({ id: omitted.id, reason: omitted.reason }));
    }
    for (const value of matched.selected) selected.push(Object.freeze({ ...entry, payload: value.payload }));
  }
  // Preserve declaration order even when omissions occurred at different gates.
  const omitted = snapshot.selected.flatMap(({ id }) => {
    const omission = omissions.get(id);
    return omission ? [omission] : [];
  });
  return Object.freeze({ ok: true, selected: Object.freeze(selected), omitted: Object.freeze(omitted) });
}
