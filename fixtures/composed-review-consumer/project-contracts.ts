import type { ArtifactPlanner, LockEntry, PlannerInput, PlanResult } from "@extension-foundation/artifact-planner";
import type { ArtifactRequest, NodeArtifactVerifier, VerifiedNodeArtifact } from "@extension-foundation/node-artifact";
import type { CandidateDescription } from "live-module-updates";
import type { ReviewSettings } from "./project-review-contract.js";

/** This editable owner profile is distinct from an EF payload revision or a library version. */
export const projectReviewInvocationContract = Object.freeze({ id: "project/review-invocation", revision: "1" } as const);
export const projectReviewCapability = Object.freeze({ id: "document/review-rule", revision: 2 } as const);
export const projectReviewCompositionProfile = "project/review";
export const projectReviewArtifactBinding = Object.freeze({ contract: "document/review-rule", revision: 2, loader: "document-review-v2" } as const);
export const projectQuotaInvocationContract = Object.freeze({ id: "project/quota-invocation", revision: "1" } as const);
export const projectQuotaArtifactBinding = Object.freeze({ contract: "scheduler/quota", revision: 1, loader: "scheduler-quota-v1" } as const);
export const projectQuotaCapability = Object.freeze({ id: "scheduler/quota", revision: 1 } as const);
export const projectQuotaCompositionProfile = "project/quota";

export interface ProjectInstallation {
  readonly domainId: string;
  readonly installationId: string;
  readonly scope: string;
  readonly target: string;
}

/** The point owner defines configuration. Other projects supply their own semantic profile. */
export interface ProjectConfiguration {
  readonly desiredRevision: string;
  readonly configurationRevision: string;
  readonly review?: ReviewSettings;
}

export interface ProjectBasis {
  readonly installation: ProjectInstallation;
  readonly configuration: ProjectConfiguration;
  /** Content identity only. The publication owner separately tracks freshness and ABA. */
  readonly basisId: string;
}

export interface ProjectReviewCandidate {
  readonly description: CandidateDescription;
  readonly artifact: VerifiedNodeArtifact;
  readonly encodedContributions: string;
  readonly configuredSettings: ReviewSettings | undefined;
  /** The older paired declaration profile remains the default. */
  readonly contributionProfile?: "review-only";
}

/** Every approved artifact has an explicit owner role; artifact dependencies do not create GM slots. */
export interface ProjectArtifactBinding extends LockEntry {
  readonly role: "review" | "quota" | "artifact-only";
}

export interface ProjectSelectedArtifact {
  readonly entry: LockEntry;
  readonly role: ProjectArtifactBinding["role"];
  readonly artifact: VerifiedNodeArtifact;
}

export interface ProjectSelection extends ProjectBasis {
  readonly plan: Extract<PlanResult, { readonly status: "planned" }>;
  readonly candidate: ProjectReviewCandidate;
  /** The exact domain projection; plan retains the complete selected installation. */
  readonly selectedArtifacts: readonly ProjectSelectedArtifact[];
}

/** These are existing planner inputs, not a second manifest or composition graph. */
export type ProjectPlanningInput = Omit<PlannerInput,
  "policy" | "scope" | "target" | "expectedRevision" | "hostRevision" | "releases" | "manifests">;

export interface ProjectSelectionRequest {
  readonly installation: ProjectInstallation;
  readonly configuration: ProjectConfiguration;
  readonly generationId: string;
  readonly artifacts: readonly ArtifactRequest[];
  readonly bindings: readonly ProjectArtifactBinding[];
  readonly planning: ProjectPlanningInput;
  readonly planner: ArtifactPlanner;
  readonly verifier: NodeArtifactVerifier;
  /** Capture this ordinary callback before awaiting; publication still checks its own atomic basis. */
  readonly currentBasis: (this: void) => string;
}

export interface ProjectQuotaCandidate {
  readonly description: CandidateDescription;
  readonly artifact: VerifiedNodeArtifact;
  readonly encodedContributions: string;
}

export interface ProjectQuotaSelection extends ProjectBasis {
  readonly plan: ProjectSelection["plan"];
  readonly candidate: ProjectQuotaCandidate;
  readonly selectedArtifacts: readonly ProjectSelectedArtifact[];
}

type ProjectDomainRequest = Pick<ProjectSelectionRequest, "installation" | "configuration" | "generationId" | "currentBasis">;
export type ProjectInventoryRequest = Omit<ProjectSelectionRequest, "installation" | "configuration" | "generationId">;

/** Literal two-owner profile; not a generic plugin/domain partitioning protocol. */
export interface ProjectMultiSelectionRequest extends Omit<ProjectInventoryRequest, "currentBasis"> {
  readonly review: ProjectDomainRequest;
  readonly quota: ProjectDomainRequest;
}

/** Initial state ownership is independent of the semantic invocation contract. */
export type ProjectAuthoritySelection = ProjectBasis & {
  readonly candidate: { readonly description: CandidateDescription };
};
export interface ProjectQuotaInvocation { readonly queue: string; readonly occupied: number }
export interface ProjectQuotaResult { readonly allowed: boolean; readonly free: number }
