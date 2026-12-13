import { ManagedRuntime, type Context, type Effect, type Layer } from "effect";
import type { CandidateDescription, CleanupReport, PreparationCustody, PreparedGeneration } from "live-module-updates";
import { createNativeReviewCustody, type NativeReviewCustody } from "./native-resource.js";

/** This owner's flat invocation DTO, shared by the two independently installed Review profiles. */
export interface ReviewInvocation { readonly title: string; readonly publish?: boolean }
export interface ReviewInvocationResult { readonly finding: string | null; readonly published: boolean }
type ReviewService = { readonly review: (command: ReviewInvocation) => Effect.Effect<ReviewInvocationResult, Error> };
/** Shared by the two literal owner graphs; LMU remains the complete update owner. */
export function openProjectEffectCustody<R, S, Command, Result>(description: CandidateDescription, roots: Context.Service<R, S>,
  assemble: (nativeCustody: NativeReviewCustody) => Promise<Layer.Layer<R, unknown, never>>,
  capture: (this: void, command: Command) => Command,
  run: (this: void, service: S, command: Command) => Effect.Effect<Result, Error>,
): PreparationCustody<readonly [Command], Result> {
  type Generation = PreparedGeneration<readonly [Command], Result>;
  const generationId = description.generationId;
  const nativeCustody = createNativeReviewCustody(true);
  let owner: ManagedRuntime.ManagedRuntime<R, unknown> | undefined;
  let preparation: Promise<Generation> | undefined;
  let originalClose: Promise<CleanupReport> | undefined;
  let closed = false;
  const prepare = (): Promise<Generation> => {
    if (closed || preparation !== undefined) return Promise.reject(new Error("review-preparation-is-not-reusable"));
    preparation = (async () => {
      const layer = await assemble(nativeCustody);
      if (closed) throw new Error("review-preparation-closed-before-acquisition");
      const native = ManagedRuntime.make(layer);
      owner = native;
      const service = await native.runPromise(roots);
      return { invoke: (context, command) => {
        if (context.generationId !== generationId) throw new Error("wrong-review-generation");
        // Each semantic owner captures its own known flat DTO before suspension.
        return native.runPromise(run(service, capture(command)));
      } };
    })();
    return preparation;
  };
  const close = (): Promise<CleanupReport> => {
    if (originalClose !== undefined) return originalClose;
    closed = true;
    originalClose = (async (): Promise<CleanupReport> => {
      // Late acquisition and failed readiness stay with this same original owner.
      try { await preparation; } catch { /* The preparation caller retains its original failure. */ }
      const disposalDebts: unknown[] = [];
      try { await owner?.dispose(); } catch (cause) { disposalDebts.push(cause); }
      // A failed Layer may already have finalized this file; later dispose success cannot erase that result.
      const native = await nativeCustody.report();
      return Object.freeze({ complete: disposalDebts.length === 0 && native.complete, settled: native.settled,
        debts: Object.freeze([...native.debts, ...disposalDebts]) });
    })();
    return originalClose;
  };
  return { prepare, close };
}

/** Preserve the Review facade and its exact argument ownership. */
export function openReviewCustody<R>(description: CandidateDescription, roots: Context.Service<R, ReviewService>,
  assemble: (nativeCustody: NativeReviewCustody) => Promise<Layer.Layer<R, unknown, never>>,
): PreparationCustody<readonly [ReviewInvocation], ReviewInvocationResult> {
  return openProjectEffectCustody(description, roots, assemble, (command: ReviewInvocation) => {
    const { title, publish } = command;
    return Object.freeze(publish === undefined ? { title } : { title, publish });
  }, (service, command) => service.review(command));
}
