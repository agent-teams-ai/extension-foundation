import { createUpdateRuntime, type CandidateDescription, type CompatibilityPort, type PreparationPort, type UpdateAuthority,
  type UpdateLimits, type UpdateRuntime } from "live-module-updates";
import type { ReviewCommand, ReviewResult } from "./contracts.js";

export type ReviewRuntime = UpdateRuntime<readonly [ReviewCommand], ReviewResult>;
type Construction = { readonly status: "ready"; readonly runtime: ReviewRuntime }
  | { readonly status: "refused"; readonly reason: "disabled" };

export async function constructReviewRuntime(input: {
  readonly initial: CandidateDescription;
  readonly enabled: () => boolean;
  readonly authority: UpdateAuthority;
  readonly compatibility: CompatibilityPort;
  readonly preparation: PreparationPort<readonly [ReviewCommand], ReviewResult>;
  readonly limits?: UpdateLimits;
}): Promise<Construction> {
  // Both ordinary startup and fresh-process reconstruction use this same Host admission gate.
  if (!input.enabled()) return { status: "refused", reason: "disabled" };
  const initial = input.initial;
  const requireCompatible = () => {
    const result = input.compatibility.check({ candidate: initial, current: input.authority.read() });
    if (result.status !== "compatible") throw new Error("initial-review-incompatible", { cause: result });
  };
  requireCompatible();
  const domainId = input.authority.read().domainId;
  const custody = input.preparation.open({ domainId,
    request: { attemptId: "initial-review", candidate: initial }, baseline: input.authority.read() });
  const prepare = custody.prepare.bind(custody);
  const release = custody.close.bind(custody);
  let transferred = false;
  try {
    const prepared = await prepare();
    if (!input.enabled()) return { status: "refused", reason: "disabled" };
    requireCompatible();
    const runtime = createUpdateRuntime<readonly [ReviewCommand], ReviewResult>({
      domainId, authority: input.authority, compatibility: input.compatibility, preparation: input.preparation,
      initial: { candidate: initial, invoke: prepared.invoke.bind(prepared), release },
      limits: input.limits ?? { maxAttempts: 4, maxCandidates: 1, maxRetainedPredecessors: 1, maxActiveWork: 4 },
    });
    transferred = true;
    return { status: "ready", runtime };
  } finally {
    if (!transferred) {
      const cleanup = await release();
      if (!cleanup.complete) throw new Error("failed-review-construction-retains-native-debt", { cause: cleanup });
    }
  }
}
