import type { QuotaContribution, ReviewContribution } from "./review-contract.js";

// These are checked only with noEmit against the independently installed contract.
// @ts-expect-error The document point has not admitted Replace.
const operation: ReviewContribution["operation"] = "replace";
// @ts-expect-error Scheduler payloads cannot satisfy the document owner.
const review: ReviewContribution["payload"] = { capacity: 8, queues: ["review"] };
// @ts-expect-error Document settings cannot satisfy the scheduler owner.
const quota: QuotaContribution["payload"] = { limit: 5 };
void operation;
void review;
void quota;
