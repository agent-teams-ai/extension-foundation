import type { NodeArtifactTools, VerifiedNodeArtifact } from "@extension-foundation/node-artifact";
import type { CandidateDescription, Head, PublicationReceipt } from "live-module-updates";
import type { SignedInput } from "../../tests/fixtures/packaged-artifact/consumer.js";
import type { ReviewSettings } from "../../tests/fixtures/packaged-artifact/review-contract.js";

/** The existing TEST semantic contract remains independent of every construction library. */
export interface ComposedReviewInputs {
  readonly tools: NodeArtifactTools;
  readonly stagingRoot: string;
  readonly base: SignedInput;
  readonly initial: SignedInput;
  readonly replacement: SignedInput;
  readonly incompatible: SignedInput;
  /** Host-owned output survives the first child; it is outside artifact staging. */
  readonly checkpointPath: string;
  /** Explicit Host configuration overrides the replacement author's signed default. */
  readonly replacementSettings: ReviewSettings;
}

/**
 * This flat DTO is caller-owned. The prepared ModuleEntry synchronously copies
 * its scalar fields before the first suspension; later caller mutation cannot
 * rewrite that admitted invocation. This is not generic LMU argument copying.
 */
export interface ReviewCommand {
  readonly title: string;
  readonly publish?: boolean;
}

export interface ReviewResult {
  readonly finding: string | null;
  readonly published: boolean;
}

export interface CapturedReviewCandidate {
  readonly description: CandidateDescription;
  readonly artifact: VerifiedNodeArtifact;
  /** Captured canonical metadata; parsing a caller-owned copy cannot alter this closure. */
  readonly encodedContributions: string;
  readonly configuredSettings: ReviewSettings | undefined;
}

/** Private bounded orderly Host record; it is not a crash-atomic recovery contract. */
export interface ReviewCheckpoint {
  readonly schemaVersion: 1;
  readonly domainId: string;
  readonly enabled: boolean;
  readonly head: Head;
  readonly current: CandidateDescription;
  readonly receipts: readonly PublicationReceipt[];
}

export const reviewDomain = "fixture/document-review";

/** LMU invokes this application facade, not the GM ReviewPlugin or EF settings payload. */
export const reviewInvocationContract = Object.freeze({ id: "fixture/review-invocation", revision: "2" } as const);
