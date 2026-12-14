import {
  matchPointContributions,
  type OwnerExtensionPoint,
  type PointCompatibilityResult,
} from "@extension-foundation/core";
export type { CandidateEnvelope, CandidateOperation } from "./candidate-envelope-v2-contract.js";

/** TEST-only transport adapter; the ordinary core owns metadata admission. */
export type FixturePoint<Payload> = OwnerExtensionPoint<Payload>;
type TransportFailure = "invalid-json" | "encoded-byte-limit";
export interface CandidateOmission {
  readonly id: string;
  readonly reason: "unknown-point" | "unsupported-point-revision" |
    "unknown-contract" | "unsupported-revision";
}
export type CandidateDecision<Payload> =
  | { readonly ok: false; readonly reason: TransportFailure; readonly contribution?: never }
  | Extract<PointCompatibilityResult<Payload>, { readonly ok: false }>
  | { readonly ok: true;
      readonly selected: Extract<PointCompatibilityResult<Payload>, { readonly ok: true }>["selected"];
      readonly omitted: readonly CandidateOmission[] };

// This TEST Host bounds its transport independently of the core metadata budget.
// A production decoder owns its admitted byte limit; this is not a public cap.
export const fixtureEncodedByteLimit = 65_536;
const refuse = (reason: TransportFailure): CandidateDecision<never> => Object.freeze({ ok: false, reason });

/**
 * Decode bounded JSON, then use the installed core's exact point/operation/
 * contract matcher. It captures trusted owners and the complete inert carrier
 * before invoking any payload predicate. The standalone draft schema remains
 * author guidance with independent structural conformance, not a second matcher.
 * No loader, grant, provider selection, lifecycle or effect owner is introduced.
 */
export function qualifyCandidate<Payload>(
  encoded: string,
  points: readonly FixturePoint<Payload>[],
): CandidateDecision<Payload> {
  if (typeof encoded !== "string") return refuse("invalid-json");
  if (encoded.length > fixtureEncodedByteLimit || Buffer.byteLength(encoded, "utf8") > fixtureEncodedByteLimit) {
    return refuse("encoded-byte-limit");
  }
  let decoded: unknown;
  try { decoded = JSON.parse(encoded); }
  catch { return refuse("invalid-json"); }
  const matched = matchPointContributions<Payload>(decoded, points);
  if (!matched.ok) return matched;
  return Object.freeze({ ok: true, selected: matched.selected,
    omitted: Object.freeze(matched.omitted.map(({ id, reason }) => Object.freeze({ id, reason }))) });
}
