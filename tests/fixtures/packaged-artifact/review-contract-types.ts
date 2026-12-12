import type { QuotaContribution, ReviewContribution } from "./review-contributions.js";
import type { QuotaPlugin, QuotaSettings, ReviewPlugin, ReviewSettings } from "./review-contract.js";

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
// @ts-expect-error A provider cannot require a receiver supplied by the caller.
const receiverReview: ReviewPlugin["review"] = function(this: { prefix: string }, _title: string, _settings: ReviewSettings) { return this.prefix; };
// @ts-expect-error Finding publication is an ordinary callable, not a receiver-bound method.
const receiverPublish: ReviewPlugin["publishFinding"] = function(this: { allowed: boolean }, _finding: string) { return this.allowed; };
// @ts-expect-error Quota implementations must also be callable without a supplied receiver.
const receiverQuota: QuotaPlugin["admitQueue"] = function(this: { allowed: boolean }, _queue: string, occupied: number, settings: QuotaSettings) {
  return { allowed: this.allowed, free: settings.capacity - occupied };
};
// @ts-expect-error Authors must bind receiver-dependent formatter methods before passing them.
const receiverFormatter: NonNullable<Parameters<ReviewPlugin["review"]>[2]> = function(this: { prefix: string }, finding: string) { return this.prefix + finding; };
// @ts-expect-error The finding receiver also requires an explicit bound method or closure.
const receiverFinding: Parameters<ReviewPlugin["publishFinding"]>[1] = function(this: { allowed: boolean }, _finding: string) { return this.allowed; };
void operation;
void review;
void quota;
void pointRevision;
void narrowed;
void receiverReview;
void receiverPublish;
void receiverQuota;
void receiverFormatter;
void receiverFinding;
