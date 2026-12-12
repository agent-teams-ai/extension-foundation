import { createHash } from "node:crypto";
import { open, type FileHandle } from "node:fs/promises";
import { join } from "node:path";
import { Effect, Exit, Semaphore } from "effect";
import type { CandidateDescription } from "live-module-updates";

export interface NativeReviewRecord {
  readonly generationId: string;
  readonly path: string;
  readonly file: FileHandle;
  closeAttempts: number;
  releases: number;
}

/** One finite TEST Host budget, shared by independent LMU domains. */
export function createNativeReviewBudget(capacity: number) {
  if (!Number.isSafeInteger(capacity) || capacity < 1 || capacity > 8) throw new Error("invalid-native-review-capacity");
  return { capacity, permits: Semaphore.makeUnsafe(capacity),
    observed: { held: 0, peak: 0, opened: 0, closed: 0, refused: 0, openFailures: 0 } };
}

export type NativeReviewBudget = ReturnType<typeof createNativeReviewBudget>;

export interface ReviewEnvironment {
  readonly directory: string;
  readonly borrowed: FileHandle;
  readonly records: NativeReviewRecord[];
  /** Host observations, independent of optional instrumentation inside reference authors. */
  readonly observations: { evaluations: number; effects: number };
  readonly budget?: NativeReviewBudget;
  readonly afterAcquire?: (record: NativeReviewRecord) => Promise<void>;
  readonly beforeNativeClose?: (record: NativeReviewRecord) => Promise<void>;
  readonly beforeInvoke: (generationId: string) => Promise<void>;
  readonly mayEvaluate: () => boolean;
  readonly receive: (candidate: CandidateDescription, finding: string) => boolean;
}

/** The preparation owner supplies its actual LMU domain, never a command field. */
export interface ScopedReviewEnvironment extends ReviewEnvironment {
  readonly domainId: string;
  /** Independently owned project installations may use the same local LMU domain label. */
  readonly installationId?: string;
}

/** Domain-local generation identities must not collide in a shared native parent. */
export function reviewResourcePath(directory: string, domainId: string, generationId: string, installationId?: string): string {
  const identity = installationId === undefined ? [domainId, generationId] : [installationId, domainId, generationId];
  const key = createHash("sha256").update(JSON.stringify(identity)).digest("hex");
  return join(directory, `${key}.txt`);
}

export const ioError = (cause: unknown): Error => cause instanceof Error ? cause : new Error(String(cause));

/** Effect owns the actual FD; observations never substitute for its original close flight. */
export function acquireReviewFile(candidate: CandidateDescription, environment: ScopedReviewEnvironment) {
  const budget = environment.budget;
  return Effect.acquireRelease(Effect.gen(function* () {
    if (budget !== undefined) {
      if (!(yield* budget.permits.takeIfAvailable(1))) {
        budget.observed.refused++;
        return yield* Effect.fail(new Error("native-review-capacity"));
      }
      budget.observed.held++;
      budget.observed.peak = Math.max(budget.observed.peak, budget.observed.held);
    }
    const opened = yield* Effect.exit(Effect.tryPromise({ try: async () => {
      const path = reviewResourcePath(environment.directory, environment.domainId, candidate.generationId, environment.installationId);
      const file = await open(path, "wx+");
      const record = { generationId: candidate.generationId, path, file, closeAttempts: 0, releases: 0 };
      environment.records.push(record);
      return record;
    }, catch: ioError }));
    if (Exit.isFailure(opened)) {
      if (budget !== undefined) {
        yield* budget.permits.release(1);
        budget.observed.held--;
        budget.observed.openFailures++;
      }
      return yield* Effect.failCause(opened.cause);
    }
    if (budget !== undefined) budget.observed.opened++;
    return opened.value;
  }), record => Effect.gen(function* () {
    yield* Effect.promise(async () => {
      record.closeAttempts++;
      await environment.beforeNativeClose?.(record);
      await record.file.close();
      record.releases++;
    });
    // A rejected native close must leave the permit charged. The counters only
    // observe the semaphore; they never decide whether another owner may open.
    if (budget !== undefined) {
      yield* budget.permits.release(1);
      budget.observed.held--;
      budget.observed.closed++;
    }
  }));
}

export function readMarker(file: FileHandle, expected: string) {
  return Effect.tryPromise({ try: async () => {
    const bytes = new Uint8Array(Buffer.byteLength(expected));
    const read = await file.read(bytes, 0, bytes.length, 0);
    if (read.bytesRead !== bytes.length || Buffer.from(bytes).toString("utf8") !== expected) {
      throw new Error("generation-owned-file-does-not-match");
    }
  }, catch: ioError });
}
