import type { PreparationPort } from "live-module-updates";
import { selectCandidate } from "./candidate.js";
import type { CapturedReviewCandidate, ReviewCommand, ReviewResult } from "./contracts.js";
import type { ReviewEnvironment } from "./native-resource.js";
import { ReviewRoots } from "./review.declaration.js";
import { prepareReviewGraph } from "./review.module.js";
import { openReviewCustody } from "./review-custody.js";

export function createReviewPreparation(candidates: readonly CapturedReviewCandidate[], environment: ReviewEnvironment): PreparationPort<readonly [ReviewCommand], ReviewResult> {
  return { open: context => {
    const candidate = selectCandidate(candidates, context.request.candidate);
    const scoped = { ...environment, domainId: context.domainId };
    return openReviewCustody(candidate.description, ReviewRoots,
      nativeCustody => prepareReviewGraph(candidate, { ...scoped, nativeCustody }));
  } };
}
