import type { QuotaContribution, ReviewContribution } from "./review-contributions.js";

/** Author-owned data: compiled to an asset before signing, never evaluated by the Host. */
export const contributions = [
  { schemaVersion: 2, id: "document/title-length", extensionPoint: { id: "document/review", revision: 1 },
    contract: { id: "document/review-rule", revision: 1 }, operation: "add", required: true, payload: { limit: 80 } },
  { schemaVersion: 2, id: "account/review-budget", extensionPoint: { id: "scheduler/admission", revision: 1 },
    contract: { id: "scheduler/quota", revision: 5 }, operation: "add", required: true,
    payload: { capacity: 8, queues: ["review", "export"] } },
] as const satisfies readonly (ReviewContribution | QuotaContribution)[];
