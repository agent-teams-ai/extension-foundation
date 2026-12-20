import { createUpdateRuntime, type CleanupReport, type CloseSnapshot, type CompatibilityPort, type PreparationPort,
  type UpdateAuthority, type UpdateLimits, type UpdateRuntime } from "live-module-updates";
import { captureProjectCandidate } from "./project-authority.js";
import type { ProjectAuthoritySelection, ProjectQuotaInvocation, ProjectQuotaResult, ProjectQuotaSelection, ProjectSelection } from "./project-contracts.js";
import type { ReviewInvocation, ReviewInvocationResult } from "./review-custody.js";

export type ProjectReviewRuntime = UpdateRuntime<readonly [ReviewInvocation], ReviewInvocationResult>;
export type ProjectQuotaRuntime = UpdateRuntime<readonly [ProjectQuotaInvocation], ProjectQuotaResult>;

type ProjectCleanupState = CloseSnapshot["snapshot"]["generations"][number]["cleanup"]["latest"];
export interface ProjectCleanupReport extends CleanupReport {
  readonly raw: CleanupReport | CloseSnapshot;
  readonly observations: readonly { readonly scope: string; readonly original: ProjectCleanupState; readonly latest: ProjectCleanupState }[];
}

/** TEST owner projection only; neither retries cleanup nor rewrites an original report. */
export function readProjectCleanupReport(raw: CleanupReport | CloseSnapshot): ProjectCleanupReport {
  const debts: unknown[] = [];
  const generations = new Set<string>();
  const observations: { scope: string; original: ProjectCleanupState; latest: ProjectCleanupState }[] = [];
  let complete = raw.complete;
  let settled = true;
  const issue = (code: string, scope: string) => { complete = false; debts.push(Object.freeze({ code, scope })); };
  const report = (value: CleanupReport, scope: string) => {
    debts.push(...value.debts);
    complete = complete && value.complete;
    settled = settled && value.settled;
    if ((!value.complete || !value.settled) && value.debts.length === 0) issue("project.cleanup-incomplete", scope);
  };
  const cleanup = (value: CloseSnapshot["snapshot"]["generations"][number]["cleanup"], scope: string) => {
    observations.push(Object.freeze({ scope, original: value.original, latest: value.latest }));
    if (!value.requested) issue("project.cleanup-not-requested", scope);
    if (value.latest.status === "settled") report(value.latest.report, scope);
    else { settled = false; issue("project.cleanup-" + value.latest.status, scope); }
  };
  const generation = (value: CloseSnapshot["snapshot"]["generations"][number], scope: string) => {
    if (generations.has(value.generationId)) return;
    generations.add(value.generationId);
    if (!value.sealed || value.pendingWork !== 0) { settled = false; issue("project.generation-not-drained", scope); }
    cleanup(value.cleanup, scope);
  };
  if ("snapshot" in raw) {
    const snapshot = raw.snapshot;
    if (!snapshot.closed || !snapshot.ownershipReleased) { settled = false; issue("project.runtime-ownership-retained", "runtime"); }
    for (const value of snapshot.generations) generation(value, "generation/" + value.generationId);
    for (const value of snapshot.attempts) {
      const scope = "attempt/" + value.attemptId;
      if (!value.settled || value.holds.length !== 0) { settled = false; issue("project.attempt-not-settled", scope); }
      if (value.candidateLifetime !== undefined) generation(value.candidateLifetime, scope + "/candidate");
      if (value.predecessorLifetime !== undefined) generation(value.predecessorLifetime, scope + "/predecessor");
      if (value.unregisteredCleanup !== undefined) cleanup(value.unregisteredCleanup, scope + "/unregistered");
    }
  } else report(raw, "initial-acquisition");
  if (!raw.complete && debts.length === 0) issue("project.close-incomplete", "host");
  return Object.freeze({ raw, complete: complete && settled && debts.length === 0, settled,
    debts: Object.freeze(debts), observations: Object.freeze(observations) });
}

/**
 * Project startup owns the initial custody before its first await. Successful
 * construction transfers it to LMU; failure leaves the original close reachable.
 */
interface ProjectHostInput<Args extends readonly unknown[], Result> {
  readonly initial: ProjectAuthoritySelection;
  readonly authority: UpdateAuthority;
  readonly compatibility: CompatibilityPort;
  readonly preparation: PreparationPort<Args, Result>;
  readonly limits?: UpdateLimits;
}

function createProjectHost<Args extends readonly unknown[], Result>(input: ProjectHostInput<Args, Result>, initialAttemptId: string) {
  const initial = captureProjectCandidate(input.initial.candidate.description);
  const domainId = input.initial.installation.domainId;
  const authority: UpdateAuthority = Object.freeze({ read: input.authority.read.bind(input.authority),
    publish: input.authority.publish.bind(input.authority), lookup: input.authority.lookup.bind(input.authority) });
  const compatibility: CompatibilityPort = Object.freeze({ check: input.compatibility.check.bind(input.compatibility) });
  const preparation = Object.freeze({ open: input.preparation.open.bind(input.preparation) });
  const limits = Object.freeze({ ...(input.limits ?? { maxAttempts: 16, maxCandidates: 1, maxRetainedPredecessors: 1, maxActiveWork: 4 }) });
  let runtime: UpdateRuntime<Args, Result> | undefined;
  let starting: Promise<UpdateRuntime<Args, Result>> | undefined;
  let releaseInitial: (() => Promise<CleanupReport>) | undefined;
  let originalCleanup: Promise<CleanupReport> | undefined;
  let stopped = false;
  const closeInitial = (): Promise<CleanupReport> => {
    if (releaseInitial === undefined) return Promise.resolve({ complete: true, settled: true, debts: [] });
    // Store the original flight before calling the foreign owner, including a synchronous throw.
    originalCleanup ??= Promise.resolve().then(releaseInitial);
    return originalCleanup;
  };
  const bootstrap = async (): Promise<UpdateRuntime<Args, Result>> => {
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
      const custody = preparation.open({ domainId, request: { attemptId: initialAttemptId, candidate: initial }, baseline });
      const prepare = custody.prepare.bind(custody);
      releaseInitial = custody.close.bind(custody);
      // Retain the original owner before executing any acquisition or awaiting readiness.
      if (stopped) throw new Error("project-bootstrap-closed");
      const prepared = await prepare();
      requireCompatible();
      const created = createUpdateRuntime<Args, Result>({ domainId, authority, compatibility, preparation,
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
    start: (): Promise<UpdateRuntime<Args, Result>> => {
      if (starting !== undefined) return starting;
      if (stopped) return Promise.reject(new Error("project-host-closed"));
      const pending = Promise.withResolvers<UpdateRuntime<Args, Result>>();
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

/** Two literal facades share startup ownership, not their semantic operations or heads. */
export function createProjectReviewHost(input: ProjectHostInput<readonly [ReviewInvocation], ReviewInvocationResult> & {
  readonly initial: ProjectSelection;
}) {
  return createProjectHost(input, "initial-project-review");
}
export function createProjectQuotaHost(input: ProjectHostInput<readonly [ProjectQuotaInvocation], ProjectQuotaResult> & {
  readonly initial: ProjectQuotaSelection;
}) {
  return createProjectHost(input, "initial-project-quota");
}

/** Isolated TEST title profile uses the same LMU bootstrap/custody owner. */
export function createProjectTitleHost(input: ProjectHostInput<readonly [string, AbortSignal], readonly string[]>) {
  return createProjectHost(input, "initial-project-title");
}
