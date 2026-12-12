import { createUpdateRuntime, type CleanupReport, type CloseSnapshot, type CompatibilityPort, type PreparationPort,
  type UpdateAuthority, type UpdateLimits, type UpdateRuntime } from "live-module-updates";
import { captureProjectCandidate } from "./project-authority.js";
import type { ProjectSelection } from "./project-contracts.js";
import type { ReviewInvocation, ReviewInvocationResult } from "./review-custody.js";

export type ProjectReviewRuntime = UpdateRuntime<readonly [ReviewInvocation], ReviewInvocationResult>;

/**
 * Project startup owns the initial custody before its first await. Successful
 * construction transfers it to LMU; failure leaves the original close reachable.
 */
export function createProjectReviewHost(input: {
  readonly initial: ProjectSelection;
  readonly authority: UpdateAuthority;
  readonly compatibility: CompatibilityPort;
  readonly preparation: PreparationPort<readonly [ReviewInvocation], ReviewInvocationResult>;
  readonly limits?: UpdateLimits;
}) {
  const initial = captureProjectCandidate(input.initial.candidate.description);
  const domainId = input.initial.installation.domainId;
  const authority: UpdateAuthority = Object.freeze({ read: input.authority.read.bind(input.authority),
    publish: input.authority.publish.bind(input.authority), lookup: input.authority.lookup.bind(input.authority) });
  const compatibility: CompatibilityPort = Object.freeze({ check: input.compatibility.check.bind(input.compatibility) });
  const preparation = Object.freeze({ open: input.preparation.open.bind(input.preparation) });
  const limits = Object.freeze({ ...(input.limits ?? { maxAttempts: 16, maxCandidates: 1, maxRetainedPredecessors: 1, maxActiveWork: 4 }) });
  let runtime: ProjectReviewRuntime | undefined;
  let starting: Promise<ProjectReviewRuntime> | undefined;
  let releaseInitial: (() => Promise<CleanupReport>) | undefined;
  let originalCleanup: Promise<CleanupReport> | undefined;
  let stopped = false;
  const closeInitial = (): Promise<CleanupReport> => {
    if (releaseInitial === undefined) return Promise.resolve({ complete: true, settled: true, debts: [] });
    // Store the original flight before calling the foreign owner, including a synchronous throw.
    originalCleanup ??= Promise.resolve().then(releaseInitial);
    return originalCleanup;
  };
  const bootstrap = async (): Promise<ProjectReviewRuntime> => {
    let transferred = false;
    try {
      const observed = authority.read();
      const baseline = Object.freeze({ domainId: observed.domainId, basis: observed.basis,
        head: Object.freeze({ generationId: observed.head.generationId, revision: observed.head.revision }) });
      const requireCompatible = () => {
        const current = authority.read();
        if (stopped || current.domainId !== domainId || current.head.generationId !== initial.generationId ||
            current.head.revision !== baseline.head.revision || current.basis !== baseline.basis) throw new Error("stale-project-bootstrap");
        const result = compatibility.check({ candidate: initial, current });
        if (result.status !== "compatible") throw new Error("initial-project-incompatible", { cause: result });
      };
      requireCompatible();
      const custody = preparation.open({ domainId, request: { attemptId: "initial-project-review", candidate: initial }, baseline });
      const prepare = custody.prepare.bind(custody);
      releaseInitial = custody.close.bind(custody);
      // Retain the original owner before executing any acquisition or awaiting readiness.
      if (stopped) throw new Error("project-bootstrap-closed");
      const prepared = await prepare();
      requireCompatible();
      const created = createUpdateRuntime<readonly [ReviewInvocation], ReviewInvocationResult>({ domainId, authority, compatibility, preparation,
        initial: { candidate: initial, invoke: prepared.invoke.bind(prepared), release: releaseInitial }, limits });
      runtime = created;
      transferred = true;
      return created;
    } finally {
      if (!transferred && releaseInitial !== undefined) {
        // A failure remains the startup result; its original cleanup is independently observable and retained.
        try { await closeInitial(); } catch { /* Do not hide the preparation failure or lose its owner's rejected close. */ }
      }
    }
  };
  return Object.freeze({
    start: (): Promise<ProjectReviewRuntime> => {
      if (starting !== undefined) return starting;
      if (stopped) return Promise.reject(new Error("project-host-closed"));
      const pending = Promise.withResolvers<ProjectReviewRuntime>();
      starting = pending.promise;
      void bootstrap().then(pending.resolve, pending.reject);
      return starting;
    },
    close: (): Promise<CleanupReport | CloseSnapshot> => {
      stopped = true;
      if (runtime !== undefined) return runtime.close();
      if (releaseInitial !== undefined || starting === undefined) return closeInitial();
      return starting.then(value => value.close(), () => closeInitial());
    },
    /** Startup failure cleanup only. After transfer, LMU owns and reports the initial generation's cleanup. */
    initialCleanup: (): Promise<CleanupReport> | undefined => originalCleanup,
  });
}
