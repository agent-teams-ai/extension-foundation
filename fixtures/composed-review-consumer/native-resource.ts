import { createHash } from "node:crypto";
import { open, type FileHandle } from "node:fs/promises";
import { join } from "node:path";
import { Effect, Exit, Semaphore } from "effect";
import type { CandidateDescription, CleanupReport } from "live-module-updates";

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
  /** The preparation creates this actual native owner before any acquisition. */
  readonly nativeCustody?: NativeReviewCustody;
}

/** One owned file in this literal Review graph; observation arrays never establish custody. */
export interface NativeReviewCustody {
  readonly reserve: () => void;
  readonly adopt: (record: NativeReviewRecord, environment: ScopedReviewEnvironment) => void;
  readonly finalize: Effect.Effect<void>;
  readonly report: () => Promise<CleanupReport>;
}

export function createNativeReviewCustody(capturedByPreparation = false): NativeReviewCustody {
  let reserved = false;
  let closeNative: Effect.Effect<void> | undefined;
  let originalClose: Promise<CleanupReport> | undefined;
  const finalize = Effect.suspend(() => {
    if (originalClose !== undefined) {
      const original = originalClose;
      return Effect.asVoid(Effect.promise(() => original));
    }
    const pending = Promise.withResolvers<CleanupReport>();
    originalClose = pending.promise;
    return Effect.gen(function* () {
      const result = yield* Effect.exit(closeNative ?? Effect.void);
      pending.resolve(Object.freeze({ complete: Exit.isSuccess(result), settled: true,
        debts: Object.freeze(Exit.isFailure(result) ? [result.cause] : []) }));
      // The same preparation reports this native debt; do not duplicate it inside dispose's failure.
      // Raw graph callers without that owner keep the former thrown-finalizer behavior.
      if (!capturedByPreparation && Exit.isFailure(result)) return yield* Effect.failCause(result.cause);
    });
  });
  return Object.freeze({
    reserve: () => {
      if (reserved) throw new Error("review-native-owner-already-reserved");
      reserved = true;
    },
    adopt: (record: NativeReviewRecord, environment: ScopedReviewEnvironment) => {
      if (!reserved || closeNative !== undefined) throw new Error("invalid-review-native-adoption");
      const file = record.file;
      const close = file.close.bind(file);
      const beforeNativeClose = environment.beforeNativeClose?.bind(environment);
      const budget = environment.budget;
      const permits = budget?.permits;
      closeNative = Effect.gen(function* () {
        yield* Effect.promise(async () => {
          record.closeAttempts++;
          await beforeNativeClose?.(record);
          await close();
          record.releases++;
        });
        // Success includes the actual permit release; counters only observe that operation.
        if (budget !== undefined && permits !== undefined) {
          yield* permits.release(1);
          budget.observed.held--;
          budget.observed.closed++;
        }
      });
    },
    finalize,
    report: () => originalClose ?? Promise.resolve(closeNative === undefined
      ? { complete: true, settled: true, debts: [] }
      : { complete: false, settled: false, debts: [new Error("review-native-finalizer-not-started")] }),
  });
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
  const nativeCustody = environment.nativeCustody ?? createNativeReviewCustody();
  return Effect.acquireRelease(Effect.gen(function* () {
    nativeCustody.reserve();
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
      nativeCustody.adopt(record, environment);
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
  }), () => nativeCustody.finalize);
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
