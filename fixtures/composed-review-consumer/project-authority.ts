import type { CandidateDescription, Head, PublicationReceipt, PublicationRequest, PublicationResult, UpdateAuthority } from "live-module-updates";
import type { ProjectAuthoritySelection, ProjectBasis, ProjectSelection } from "./project-contracts.js";
import { captureProjectBasis } from "./project-selection.js";

export interface ProjectReviewOwnerPorts {
  readonly authority: UpdateAuthority;
  readonly isCurrent: (this: void, basisId: string) => boolean;
  /** The owner checks current authority and performs the effect in one operation. */
  readonly receive: (this: void, candidate: CandidateDescription, finding: string) => boolean;
}

export const captureProjectCandidate = (value: CandidateDescription): CandidateDescription => Object.freeze({
  generationId: value.generationId, closureId: value.closureId,
  contract: Object.freeze({ id: value.contract.id, revision: value.contract.revision }), profile: value.profile,
});
export const sameProjectCandidate = (left: CandidateDescription, right: CandidateDescription): boolean =>
  left.generationId === right.generationId && left.closureId === right.closureId && left.contract.id === right.contract.id &&
  left.contract.revision === right.contract.revision && left.profile === right.profile;
const captureRequest = (value: PublicationRequest): PublicationRequest => Object.freeze({
  domainId: value.domainId, attemptId: value.attemptId, basis: value.basis,
  expectedHead: Object.freeze({ generationId: value.expectedHead.generationId, revision: value.expectedHead.revision }),
  candidate: captureProjectCandidate(value.candidate),
});
const sameRequest = (left: PublicationRequest, right: PublicationRequest): boolean =>
  left.domainId === right.domainId && left.attemptId === right.attemptId && left.basis === right.basis &&
  left.expectedHead.generationId === right.expectedHead.generationId && left.expectedHead.revision === right.expectedHead.revision &&
  sameProjectCandidate(left.candidate, right.candidate);

/**
 * Editable single-process project authority. This state outlives its generations;
 * it is not a durable store, a permission service, or a second update coordinator.
 */
export function createProjectAuthority(initial: ProjectAuthoritySelection, options: { readonly receiptCapacity?: number } = {}) {
  const receiptCapacity = options.receiptCapacity ?? 16;
  if (!Number.isSafeInteger(receiptCapacity) || receiptCapacity < 1 || receiptCapacity > 64) throw new Error("invalid-project-receipt-capacity");
  let desired = captureProjectBasis(initial.installation, initial.configuration);
  if (desired.basisId !== initial.basisId) throw new Error("invalid-project-basis");
  const installation = desired.installation;
  let current = captureProjectCandidate(initial.candidate.description);
  let head: Head = Object.freeze({ generationId: current.generationId, revision: "project-head/0" });
  let epoch = 0;
  let enabled = true;
  const receipts = new Map<string, PublicationReceipt>();
  const generations = new Set([current.generationId]);
  const basis = () => JSON.stringify(["project-authority/v1", desired.basisId, epoch, enabled]);
  const advance = () => {
    if (!Number.isSafeInteger(epoch + 1)) throw new Error("project-authority-epoch-exhausted");
    epoch++;
  };
  const authority = Object.freeze({
    read: () => ({ domainId: installation.domainId, head: { ...head }, basis: basis() }),
    publish: (input: PublicationRequest): PublicationResult => {
      const request = captureRequest(input);
      const previous = receipts.get(request.attemptId);
      if (previous !== undefined) return sameRequest(previous.request, request)
        ? previous : { status: "refused", request, reason: "attempt-payload-mismatch" };
      if (receipts.size >= receiptCapacity) return { status: "refused", request, reason: "receipt-capacity" };
      const reason = !enabled ? "disabled" : request.domainId !== installation.domainId ? "wrong-domain"
        : request.expectedHead.generationId !== head.generationId || request.expectedHead.revision !== head.revision ? "stale-head"
          : request.basis !== basis() ? "stale-project-basis" : generations.has(request.candidate.generationId) ? "generation-reused" : undefined;
      const previousHead = head;
      const receipt: PublicationReceipt = reason === undefined
        ? Object.freeze({ status: "committed", request, previousHead,
          head: Object.freeze({ generationId: request.candidate.generationId, revision: `project-head/${receipts.size + 1}` }) })
        : Object.freeze({ status: "rejected", request, previousHead, reason });
      // The same owner compares basis/head and commits head/original receipt without suspension or candidate code.
      if (receipt.status === "committed") {
        head = receipt.head;
        current = request.candidate;
        generations.add(head.generationId);
      }
      receipts.set(request.attemptId, receipt);
      return receipt;
    },
    lookup: (request: PublicationRequest) => {
      const receipt = receipts.get(request.attemptId);
      return receipt !== undefined && sameRequest(receipt.request, request)
        ? { status: "known" as const, receipt } : { status: "unknown" as const };
    },
  }) satisfies UpdateAuthority;
  return Object.freeze({
    authority,
    desiredBasis: (): ProjectBasis => desired,
    setDesired: (input: ProjectBasis) => {
      const next = captureProjectBasis(input.installation, input.configuration);
      if (next.basisId !== input.basisId || Object.keys(installation).some(key =>
        installation[key as keyof typeof installation] !== next.installation[key as keyof typeof installation])) {
        throw new Error("project-installation-mismatch");
      }
      if (next.basisId !== desired.basisId) { advance(); desired = next; }
    },
    /** Invalidate publication baselines without revoking the current generation's execution rights. */
    invalidateBasis: () => { advance(); },
    setEnabled: (value: boolean) => { if (enabled !== value) { advance(); enabled = value; } },
    isCurrent: (basisId: string) => enabled && desired.basisId === basisId,
    isActiveCandidate: (candidate: CandidateDescription) => enabled && sameProjectCandidate(current, candidate),
  });
}

/** Review owns its protected business receiver, separately from domain publication. */
export function createProjectReviewOwner(initial: ProjectSelection, options: { readonly receiptCapacity?: number } = {}) {
  const owner = createProjectAuthority(initial, options);
  let granted = false;
  const findings: string[] = [];
  return Object.freeze({ ...owner,
    setGrant: (value: boolean) => { granted = value; },
    receive: (candidate: CandidateDescription, finding: string) => {
      if (!granted || !owner.isActiveCandidate(candidate)) return false;
      findings.push(finding);
      return true;
    },
    findings: (): readonly string[] => Object.freeze([...findings]),
  });
}
