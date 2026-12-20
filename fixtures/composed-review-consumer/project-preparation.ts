import type { CandidateDescription, CompatibilityPort, PreparationPort } from "live-module-updates";
import { sameProjectCandidate, type ProjectReviewOwnerPorts } from "./project-authority.js";
import type { ProjectAuthoritySelection, ProjectQuotaInvocation, ProjectQuotaResult, ProjectQuotaSelection, ProjectSelection } from "./project-contracts.js";
import { projectQuotaConfiguration, projectReviewConfiguration } from "./project-metadata.js";
import { prepareProjectQuotaGraph, prepareProjectReviewGraph, ProjectQuotaRoots, ProjectReviewRoots } from "./project-assembly.js";
import type { NativeReviewRecord, ReviewEnvironment } from "./native-resource.js";
import { openProjectEffectCustody, openReviewCustody, type ReviewInvocation, type ReviewInvocationResult } from "./review-custody.js";

export type ProjectReviewEnvironment = Omit<ReviewEnvironment, "mayEvaluate" | "receive" | "beforeInvoke" | "afterAcquire" | "beforeNativeClose"> & {
  readonly beforeInvoke: (this: void, generationId: string) => Promise<void>;
  readonly afterAcquire?: (this: void, record: NativeReviewRecord) => Promise<void>;
  readonly beforeNativeClose?: (this: void, record: NativeReviewRecord) => Promise<void>;
};

/** Common selected-descriptor and current-basis guard for the literal project graphs. */
export function createProjectPorts<S extends ProjectAuthoritySelection, Args extends readonly unknown[], Result>(
  resolveSelection: (this: void, description: CandidateDescription) => S | undefined,
  isCurrent: ProjectReviewOwnerPorts["isCurrent"],
  validate: (this: void, selection: S) => void,
  open: (this: void, selection: S, domainId: string) => ReturnType<PreparationPort<Args, Result>["open"]>,
): { readonly compatibility: CompatibilityPort; readonly preparation: PreparationPort<Args, Result> } {
  const select = (description: CandidateDescription): S => {
    const result = resolveSelection(description);
    if (result === undefined || !sameProjectCandidate(result.candidate.description, description)) throw new Error("unselected-project-candidate");
    return result;
  };
  const compatibility = Object.freeze<CompatibilityPort>({ check: ({ candidate, current }) => {
    try {
      const selection = select(candidate);
      if (selection.installation.domainId !== current.domainId) return { status: "refused", reason: "project-domain-mismatch" };
      if (!isCurrent(selection.basisId)) return { status: "refused", reason: "stale-project-basis" };
      validate(selection);
      return { status: "compatible" };
    } catch (cause) { return { status: "refused", reason: cause instanceof Error ? cause.message : "project-compatibility-failed" }; }
  } });
  const preparation = Object.freeze<PreparationPort<Args, Result>>({ open: context => {
    const selection = select(context.request.candidate);
    if (context.domainId !== selection.installation.domainId || !isCurrent(selection.basisId)) throw new Error("stale-project-preparation");
    return open(selection, context.domainId);
  } });
  return Object.freeze({ compatibility, preparation });
}

function captureEnvironment(input: ProjectReviewEnvironment) {
  const beforeNativeClose = input.beforeNativeClose;
  return Object.freeze({ ...input,
    ...(beforeNativeClose === undefined ? {} : { beforeNativeClose: (record: NativeReviewRecord) => beforeNativeClose(record) }) });
}

/** Ordinary LMU ports; durable Host sessions can attach the same preparation and compatibility. */
export function createProjectReviewPorts(resolveSelection: (this: void, description: CandidateDescription) => ProjectSelection | undefined,
  owner: Pick<ProjectReviewOwnerPorts, "isCurrent" | "receive">, input: ProjectReviewEnvironment) {
  const isCurrent = owner.isCurrent;
  const receive = owner.receive;
  const environment = captureEnvironment(input);
  return createProjectPorts<ProjectSelection, readonly [ReviewInvocation], ReviewInvocationResult>(
    resolveSelection, isCurrent, selection => { projectReviewConfiguration(selection.candidate); }, (selection, domainId) => {
      const scoped = Object.freeze({ ...environment, domainId, installationId: selection.installation.installationId,
        mayEvaluate: () => isCurrent(selection.basisId), receive });
      return openReviewCustody(selection.candidate.description, ProjectReviewRoots,
        nativeCustody => prepareProjectReviewGraph(selection, { ...scoped, nativeCustody }));
    });
}

/** Quota is read-only and receives no Review business-effect permission. */
export function createProjectQuotaPorts(resolveSelection: (this: void, description: CandidateDescription) => ProjectQuotaSelection | undefined,
  owner: Pick<ProjectReviewOwnerPorts, "isCurrent">, input: ProjectReviewEnvironment) {
  const isCurrent = owner.isCurrent;
  const environment = captureEnvironment(input);
  return createProjectPorts<ProjectQuotaSelection, readonly [ProjectQuotaInvocation], ProjectQuotaResult>(
    resolveSelection, isCurrent, selection => { projectQuotaConfiguration(selection.candidate); }, (selection, domainId) => {
      const scoped = Object.freeze({ ...environment, domainId, installationId: selection.installation.installationId,
        mayEvaluate: () => isCurrent(selection.basisId), receive: () => false });
      return openProjectEffectCustody(selection.candidate.description, ProjectQuotaRoots,
        nativeCustody => prepareProjectQuotaGraph(selection, { ...scoped, nativeCustody }),
        (command: ProjectQuotaInvocation) => Object.freeze({ queue: command.queue, occupied: command.occupied }),
        (service, command) => service.quota(command));
    });
}
