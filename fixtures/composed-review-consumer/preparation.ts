import { ManagedRuntime } from "effect";
import type { CleanupReport, PreparationCustody, PreparationPort, PreparedGeneration } from "live-module-updates";
import { selectCandidate } from "./candidate.js";
import type { CapturedReviewCandidate, ReviewCommand, ReviewResult } from "./contracts.js";
import type { ReviewEnvironment, ScopedReviewEnvironment } from "./native-resource.js";
import { ReviewRoots } from "./review.declaration.js";
import { prepareReviewGraph } from "./review.module.js";

type Generation = PreparedGeneration<readonly [ReviewCommand], ReviewResult>;

/** Foreign boundary only: LMU captures this inert native owner before calling prepare. */
function openGeneration(candidate: CapturedReviewCandidate, environment: ScopedReviewEnvironment): PreparationCustody<readonly [ReviewCommand], ReviewResult> {
  let owner: ManagedRuntime.ManagedRuntime<ReviewRoots, unknown> | undefined;
  let preparation: Promise<Generation> | undefined;
  let originalClose: Promise<CleanupReport> | undefined;
  let closed = false;
  const prepare = (): Promise<Generation> => {
    if (closed || preparation !== undefined) return Promise.reject(new Error("review-preparation-is-not-reusable"));
    preparation = (async () => {
      const layer = await prepareReviewGraph(candidate, environment);
      if (closed) throw new Error("review-preparation-closed-before-acquisition");
      const native = ManagedRuntime.make(layer);
      owner = native;
      const roots = await native.runPromise(ReviewRoots);
      return { invoke: (context, command) => {
        if (context.generationId !== candidate.description.generationId) throw new Error("wrong-review-generation");
        // Capture only this facade's known flat DTO, synchronously at entry.
        // Do not freeze the caller's object or defer copying into an Effect.
        const { title, publish } = command;
        const captured: ReviewCommand = Object.freeze(publish === undefined ? { title } : { title, publish });
        // No observer timeout or AbortSignal may detach this actual resource-using work.
        return native.runPromise(roots.review(captured));
      } };
    })();
    return preparation;
  };
  const close = (): Promise<CleanupReport> => {
    if (originalClose !== undefined) return originalClose;
    closed = true;
    originalClose = (async (): Promise<CleanupReport> => {
      // A late successful acquisition or failed graph remains under this same captured owner.
      try { await preparation; } catch { /* The original caller retains the preparation failure. */ }
      try {
        await owner?.dispose();
        return { complete: true, settled: true, debts: [] };
      } catch (cause) {
        // Native Scope has no retry/debt API. Preserve its first failure, never fabricate a retry success.
        return { complete: false, settled: true, debts: [cause] };
      }
    })();
    return originalClose;
  };
  return { prepare, close };
}

export function createReviewPreparation(candidates: readonly CapturedReviewCandidate[], environment: ReviewEnvironment): PreparationPort<readonly [ReviewCommand], ReviewResult> {
  return { open: context => openGeneration(selectCandidate(candidates, context.request.candidate),
    { ...environment, domainId: context.domainId }) };
}
