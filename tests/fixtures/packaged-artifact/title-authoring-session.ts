import type { TitlePlanProjection } from "./title-host-policy.js";
/** Finite synthetic TEST command DTO. No Host authority or model data port. */
export interface TitleAuthoringRequest {
  readonly action: "prepare" | "preview" | "try" | "update";
  readonly sourcePath: string;
  readonly metadataPath: string;
  readonly scope: string;
  readonly snapshotRevision: string;
  readonly operationId: string;
}
export interface TitleAuthoringResult {
  readonly status: "prepared" | "previewed" | "tried" | "updated" | "refused" | "unknown";
  readonly scope: string;
  readonly snapshotRevision: string;
  readonly operationId: string;
  readonly sourceDigest?: string;
  readonly artifactDigests?: readonly string[];
  readonly reason?: string;
  readonly facts?: {
    readonly profile: "TEST/title-authoring";
    readonly complete: boolean;
    readonly fresh: boolean;
    readonly installation?: "not-applied";
    readonly nativeExecution?: false;
    readonly cases?: readonly { readonly id: "with-component" | "missing-component" | "ordinary"; readonly outcome: "fits" | "remark" }[];
    readonly cleanup?: "complete";
    readonly publication?: "committed" | "rejected" | "refused" | "unknown";
    readonly generationId?: string;
  };
}

/** Private synthetic TEST owner projection; never part of the author command surface. */
export interface TitleAuthoringAuthorityFacts {
  readonly head: { readonly generationId: string; readonly revision: string };
  readonly candidate: {
    readonly generationId: string; readonly closureId: string;
    readonly contract: { readonly id: "test/isolated-title-review"; readonly revision: "1" };
    readonly profile: "cooperative-operation-v1";
  };
  readonly artifacts: readonly string[];
  readonly configurationRevision: string;
  readonly plan: TitlePlanProjection;
}
export type TitleAuthoringOwnerResult = { readonly status: "returned"; readonly generationId: string; readonly value: readonly string[] }
  | { readonly status: "refused"; readonly reason: "stale-generation" | "owner-invocation-refused" };
export interface TitleAuthoringCloseResult {
  readonly status: "closed";
  readonly cleanup: { readonly complete: boolean; readonly settled: boolean; readonly debts: readonly unknown[]; readonly reports: readonly unknown[] };
}

/** Exact captured bytes for the private TEST publisher, including the admitted declaration. */
export interface TitleAuthoringPublication {
  readonly source: string;
  readonly digest: string;
  readonly metadata: string;
  readonly metadataDigest: string;
  readonly operationId: string;
  readonly scope: string;
  readonly snapshotRevision: string;
}

/** Private owner confirmation binds one exact TEST update attempt. */
export interface TitleAuthoringApprovalPreview {
  readonly profile: "TEST/title-authoring";
  readonly scope: string;
  readonly snapshotRevision: string;
  readonly sourceDigest: string;
  readonly metadataDigest: string;
  readonly artifactDigests: readonly string[];
  readonly planDigest: string;
  readonly configurationRevision: string;
  readonly plan: TitlePlanProjection;
  readonly cases: readonly { readonly id: "with-component" | "missing-component" | "ordinary"; readonly outcome: "fits" | "remark" }[];
  readonly candidate: { readonly generationId: string; readonly closureId: string; readonly contract: { readonly id: string; readonly revision: string }; readonly profile: string };
  readonly owner: { readonly domainId: string; readonly basis: string; readonly head: { readonly generationId: string; readonly revision: string } };
}

/** Serialized input for the installed, isolated publication-freshness regression. */
export interface TitleAuthoringSnapshotRaceInputs {
  readonly tools: import("@extension-foundation/node-artifact").NodeArtifactTools;
  readonly initial: readonly import("./title-chain-inputs.js").SerializedTitleArtifact[];
  readonly publication: { readonly captured: TitleAuthoringPublication; readonly artifacts: readonly import("./title-chain-inputs.js").SerializedTitleArtifact[] };
  readonly scratchRoot: string; readonly stagingRoot: string; readonly authorRoot: string; readonly cleanupJournalRoot: string;
  readonly imageId: `sha256:${string}`; readonly dockerPath: string; readonly dockerUseSudo: boolean;
  readonly reportPath: string;
}
