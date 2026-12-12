import { withAggregateContext, type AggregateReviewInputs } from "./aggregate-context.js";
import { observeRetainedCleanupDebt } from "./aggregate-debt.js";
import { observeFailedAttemptHistory, observeReceiptCapacity } from "./aggregate-history.js";
import { observeCandidateCapacity, observeRetentionCapacity, observeSharedNativeCapacity, observeWorkCapacity } from "./aggregate-limits.js";

export type { AggregateReviewInputs } from "./aggregate-context.js";

export async function observeAggregateReview(input: AggregateReviewInputs) {
  return withAggregateContext(input, async context => ({
    profile: "finite-aggregate-native-review",
    native: await observeSharedNativeCapacity(context),
    candidate: await observeCandidateCapacity(context),
    retention: await observeRetentionCapacity(context),
    work: await observeWorkCapacity(context),
    attempts: await observeFailedAttemptHistory(context),
    receipts: await observeReceiptCapacity(context),
    cleanupDebt: await observeRetainedCleanupDebt(context),
    borrowedSiblingPreserved: true,
    userDataPreserved: true,
  }));
}
