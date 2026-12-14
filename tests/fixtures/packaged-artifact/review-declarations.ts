import { quotaBinding, quotaPayloadContract, quotaPoint, reviewBinding, reviewPayloadContract, reviewPoint,
  type QuotaContribution, type ReviewContribution } from "./review-contributions.js";

/** Author-owned data: compiled to an asset before signing, never evaluated by the Host. */
export const contributions = [
  { schemaVersion: 2, id: "document/title-length", extensionPoint: reviewPoint,
    contract: reviewPayloadContract, operation: reviewBinding.operation, required: true, payload: { limit: 80 } },
  { schemaVersion: 2, id: "account/review-budget", extensionPoint: quotaPoint,
    contract: quotaPayloadContract, operation: quotaBinding.operation, required: true,
    payload: { capacity: 8, queues: ["review", "export"] } },
] as const satisfies readonly (ReviewContribution | QuotaContribution)[];
