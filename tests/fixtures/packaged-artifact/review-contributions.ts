import type { PointContribution } from "@extension-foundation/core";
import type { QuotaSettings, ReviewSettings } from "./review-contract.js";

/** Owner-defined TEST declaration profile; the pure semantic contract does not import EF. */
export const reviewPoint = Object.freeze({ id: "document/review", revision: 1 } as const);
export const reviewPayloadContract = Object.freeze({ id: "document/review-rule", revision: 1 } as const);
export const quotaPoint = Object.freeze({ id: "scheduler/admission", revision: 1 } as const);
export const quotaPayloadContract = Object.freeze({ id: "scheduler/quota", revision: 5 } as const);

/** Exact executable ABI/loader choice, independent of contribution or GM revisions. */
export const reviewArtifactBinding = Object.freeze({
  contract: "document/review-rule", revision: 2, loader: "document-review-v2",
} as const);

export type ReviewContribution = PointContribution<ReviewSettings> & {
  readonly extensionPoint: typeof reviewPoint;
  readonly contract: typeof reviewPayloadContract;
  readonly operation: "add";
};
export type QuotaContribution = PointContribution<QuotaSettings> & {
  readonly extensionPoint: typeof quotaPoint;
  readonly contract: typeof quotaPayloadContract;
  readonly operation: "add";
};
