import type { QuotaContribution, ReviewContribution } from "./review-contributions.js";
import type { ReviewPlugin } from "./review-contract.js";

// These use the installed semantic contract and the existing public EF carrier.
// @ts-expect-error The document point has not admitted Replace.
const operation: ReviewContribution["operation"] = "replace";
// @ts-expect-error Scheduler payloads cannot satisfy the document owner.
const review: ReviewContribution["payload"] = { capacity: 8, queues: ["review"] };
// @ts-expect-error Document settings cannot satisfy the scheduler owner.
const quota: QuotaContribution["payload"] = { limit: 5 };
// @ts-expect-error A future point revision needs its own declared profile.
const pointRevision: ReviewContribution["extensionPoint"]["revision"] = 2;
// @ts-expect-error Function properties preserve provider input contravariance.
const narrowed: ReviewPlugin["review"] = (title: "one-fixed-title") => title;
void operation;
void review;
void quota;
void pointRevision;
void narrowed;
