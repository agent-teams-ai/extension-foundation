import type { CandidateDescription, CompatibilityPort, PreparationPort } from "live-module-updates";
import { sameProjectCandidate, type ProjectReviewOwnerPorts } from "./project-authority.js";
import type { ProjectSelection } from "./project-contracts.js";
import { projectReviewConfiguration } from "./project-metadata.js";
import { prepareProjectReviewGraph, ProjectReviewRoots } from "./project-assembly.js";
import type { NativeReviewRecord, ReviewEnvironment } from "./native-resource.js";
import { openReviewCustody, type ReviewInvocation, type ReviewInvocationResult } from "./review-custody.js";

export type ProjectReviewEnvironment = Omit<ReviewEnvironment, "mayEvaluate" | "receive" | "beforeInvoke" | "afterAcquire" | "beforeNativeClose"> & {
  readonly beforeInvoke: (this: void, generationId: string) => Promise<void>;
  readonly afterAcquire?: (this: void, record: NativeReviewRecord) => Promise<void>;
  readonly beforeNativeClose?: (this: void, record: NativeReviewRecord) => Promise<void>;
};

/** These are ordinary LMU ports; the PostgreSQL Host may attach the same preparation and compatibility. */
export function createProjectReviewPorts(resolveSelection: (this: void, description: CandidateDescription) => ProjectSelection | undefined,
  owner: Pick<ProjectReviewOwnerPorts, "isCurrent" | "receive">,
  input: ProjectReviewEnvironment): {
    readonly compatibility: CompatibilityPort;
    readonly preparation: PreparationPort<readonly [ReviewInvocation], ReviewInvocationResult>;
  } {
  const resolve = resolveSelection;
  const isCurrent = owner.isCurrent;
  const receive = owner.receive;
  const beforeNativeClose = input.beforeNativeClose;
  const environment = Object.freeze({ ...input,
    ...(beforeNativeClose === undefined ? {} : { beforeNativeClose: (record: NativeReviewRecord) => beforeNativeClose(record) }) });
  const select = (description: CandidateDescription): ProjectSelection => {
    const result = resolve(description);
    if (result === undefined || !sameProjectCandidate(result.candidate.description, description)) throw new Error("unselected-project-candidate");
    return result;
  };
  const compatibility = Object.freeze<CompatibilityPort>({ check: ({ candidate, current }) => {
    try {
      const selection = select(candidate);
      if (selection.installation.domainId !== current.domainId) return { status: "refused", reason: "project-domain-mismatch" };
      if (!isCurrent(selection.basisId)) return { status: "refused", reason: "stale-project-basis" };
      projectReviewConfiguration(selection.candidate);
      return { status: "compatible" };
    } catch (cause) { return { status: "refused", reason: cause instanceof Error ? cause.message : "project-compatibility-failed" }; }
  } });
  const preparation = Object.freeze<PreparationPort<readonly [ReviewInvocation], ReviewInvocationResult>>({ open: context => {
    const selection = select(context.request.candidate);
    if (context.domainId !== selection.installation.domainId || !isCurrent(selection.basisId)) throw new Error("stale-project-preparation");
    const scoped = Object.freeze({ ...environment, domainId: context.domainId, installationId: selection.installation.installationId,
      mayEvaluate: () => isCurrent(selection.basisId), receive });
    return openReviewCustody(selection.candidate.description, ProjectReviewRoots,
      nativeCustody => prepareProjectReviewGraph(selection, { ...scoped, nativeCustody }));
  } });
  return Object.freeze({ compatibility, preparation });
}
