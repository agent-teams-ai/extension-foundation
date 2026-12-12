import type {
  CandidateDescription, Head, PublicationReceipt, PublicationRequest, PublicationResult, UpdateAuthority,
} from "live-module-updates";
import { reviewDomain, type ReviewCheckpoint } from "./contracts.js";

function sameRequest(left: PublicationRequest, right: PublicationRequest): boolean {
  return left.domainId === right.domainId && left.attemptId === right.attemptId && left.basis === right.basis &&
    left.expectedHead.generationId === right.expectedHead.generationId && left.expectedHead.revision === right.expectedHead.revision &&
    left.candidate.generationId === right.candidate.generationId && left.candidate.closureId === right.candidate.closureId &&
    left.candidate.contract.id === right.candidate.contract.id && left.candidate.contract.revision === right.candidate.contract.revision &&
    left.candidate.profile === right.candidate.profile;
}

/** One finite TEST Host's canonical state; LMU remains the only update coordinator. */
export function createReviewAuthority(initial: CandidateDescription, restored?: ReviewCheckpoint,
  options: { readonly domainId?: string; readonly receiptCapacity?: number } = {}) {
  const domainId = options.domainId ?? restored?.domainId ?? reviewDomain;
  const receiptCapacity = options.receiptCapacity ?? 8;
  if (!Number.isSafeInteger(receiptCapacity) || receiptCapacity < 1 || receiptCapacity > 64 ||
    restored !== undefined && (restored.domainId !== domainId || restored.receipts.length > receiptCapacity)) {
    throw new Error("invalid-review-authority-profile");
  }
  const captureCandidate = (value: CandidateDescription) => Object.freeze({ ...value, contract: Object.freeze({ ...value.contract }) });
  const captureRequest = (value: PublicationRequest) => Object.freeze({ ...value,
    expectedHead: Object.freeze({ ...value.expectedHead }), candidate: captureCandidate(value.candidate) });
  const captureReceipt = (value: PublicationReceipt): PublicationReceipt => Object.freeze({ ...value,
    request: captureRequest(value.request), previousHead: Object.freeze({ ...value.previousHead }),
    ...(value.status === "committed" ? { head: Object.freeze({ ...value.head }) } : {}) });
  let head: Head = Object.freeze(restored === undefined
    ? { generationId: initial.generationId, revision: "review-head/0" } : { ...restored.head });
  let current = captureCandidate(restored?.current ?? initial);
  let enabled = restored?.enabled ?? true;
  let granted = false;
  const receipts = new Map((restored?.receipts ?? []).map(value => [value.request.attemptId, captureReceipt(value)]));
  const generations = new Set([initial.generationId, current.generationId, ...[...receipts.values()]
    .flatMap(value => value.status === "committed" ? [value.previousHead.generationId, value.head.generationId] : [])]);
  const writes: string[] = [];
  const basis = () => enabled ? "review-enabled/1" : "review-disabled/2";
  const authority: UpdateAuthority = {
    read: () => ({ domainId, head: { ...head }, basis: basis() }),
    publish: (input): PublicationResult => {
      const request = captureRequest(input);
      const previous = receipts.get(request.attemptId);
      if (previous !== undefined) return sameRequest(previous.request, request)
        ? previous : { status: "refused", request, reason: "attempt-payload-mismatch" };
      if (receipts.size >= receiptCapacity) return { status: "refused", request, reason: "receipt-capacity" };
      const reason = !enabled ? "disabled" : request.domainId !== domainId ? "wrong-domain"
        : request.expectedHead.generationId !== head.generationId || request.expectedHead.revision !== head.revision ? "stale-head"
          : request.basis !== basis() ? "stale-basis" : generations.has(request.candidate.generationId) ? "generation-reused" : undefined;
      const previousHead = head;
      const receipt: PublicationReceipt = reason === undefined
        ? Object.freeze({ status: "committed", request, previousHead,
          head: Object.freeze({ generationId: request.candidate.generationId, revision: `review-head/${receipts.size + 1}` }) })
        : Object.freeze({ status: "rejected", request, previousHead, reason });
      // No suspension or candidate code between the conditional check, head and original receipt.
      if (receipt.status === "committed") {
        head = receipt.head;
        current = request.candidate;
        generations.add(head.generationId);
      }
      receipts.set(request.attemptId, receipt);
      return receipt;
    },
    lookup: request => {
      const receipt = receipts.get(request.attemptId);
      return receipt !== undefined && sameRequest(receipt.request, request) ? { status: "known", receipt } : { status: "unknown" };
    },
  };
  return {
    authority, writes,
    setGrant: (value: boolean) => { granted = value; },
    disable: () => { enabled = false; },
    mayEvaluate: () => enabled,
    receive: (candidate: CandidateDescription, finding: string) => {
      if (!enabled || !granted || head.generationId !== candidate.generationId || current.closureId !== candidate.closureId) return false;
      writes.push(finding);
      return true;
    },
    checkpoint: (): ReviewCheckpoint => ({ schemaVersion: 1, domainId, enabled, head: { ...head }, current,
      receipts: [...receipts.values()] }),
  };
}
