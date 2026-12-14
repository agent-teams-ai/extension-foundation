import type { OwnerExtensionPoint, PointContributionFor } from "@extension-foundation/core";
import { quotaSettings, reviewSettings } from "./review-contract.js";

/** Owner-defined TEST declaration profile; the pure semantic contract does not import EF. */
export const reviewPoint = Object.freeze({ id: "document/review", revision: 1 } as const);
export const reviewPayloadContract = Object.freeze({ id: "document/review-rule", revision: 1 } as const);
export const quotaPoint = Object.freeze({ id: "scheduler/admission", revision: 1 } as const);
export const quotaPayloadContract = Object.freeze({ id: "scheduler/quota", revision: 5 } as const);
export const reviewBinding = { ...reviewPayloadContract, operation: "add", validate: reviewSettings } as const;
export const quotaBinding = { ...quotaPayloadContract, operation: "add", validate: quotaSettings } as const;
const reviewOwner = { ...reviewPoint, contracts: [reviewBinding] } as const satisfies OwnerExtensionPoint<unknown>;
const quotaOwner = { ...quotaPoint, contracts: [quotaBinding] } as const satisfies OwnerExtensionPoint<unknown>;

/** Exact executable ABI/loader choice, independent of contribution or GM revisions. */
export const reviewArtifactBinding = Object.freeze({
  contract: "document/review-rule", revision: 2, loader: "document-review-v2",
} as const);

export type ReviewContribution = PointContributionFor<typeof reviewOwner>;
export type QuotaContribution = PointContributionFor<typeof quotaOwner>;
