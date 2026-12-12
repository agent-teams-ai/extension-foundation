import { open, type FileHandle } from "node:fs/promises";
import { join } from "node:path";
import { Effect } from "effect";
import type { CapturedReviewCandidate } from "./contracts.js";

export interface NativeReviewRecord {
  readonly generationId: string;
  readonly path: string;
  readonly file: FileHandle;
  releases: number;
}

export interface ReviewEnvironment {
  readonly directory: string;
  readonly borrowed: FileHandle;
  readonly records: NativeReviewRecord[];
  readonly beforeInvoke: (generationId: string) => Promise<void>;
  readonly mayEvaluate: () => boolean;
  readonly receive: (candidate: CapturedReviewCandidate["description"], finding: string) => boolean;
}

export const ioError = (cause: unknown): Error => cause instanceof Error ? cause : new Error(String(cause));

/** Effect owns the actual FD; observations never substitute for its original close flight. */
export function acquireReviewFile(candidate: CapturedReviewCandidate, environment: ReviewEnvironment) {
  return Effect.acquireRelease(Effect.tryPromise({
    try: async () => {
      const path = join(environment.directory, `${candidate.description.generationId}.txt`);
      const file = await open(path, "wx+");
      const record = { generationId: candidate.description.generationId, path, file, releases: 0 };
      environment.records.push(record);
      return record;
    }, catch: ioError,
  }), record => Effect.promise(async () => {
    await record.file.close();
    record.releases++;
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
