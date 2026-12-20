import { deepEqual, equal, rejects, throws } from "node:assert/strict";
import { mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { ArtifactError } from "../../../src/features/verified-artifact/contracts.ts";
import { readCapturedAsset } from "../../../src/features/verified-artifact/evaluate.ts";
import { assertStagingEntries, captureStaged, stageFile, withStaging } from "../../../src/features/verified-artifact/staging.ts";

test("inert captured metadata remains detached after staging cleanup", async context => {
  const root = await mkdtemp(join(tmpdir(), "ef-inert-metadata-"));
  context.after(() => rm(root, { recursive: true, force: true }));
  const bytes = new TextEncoder().encode('{"schemaVersion":2,"contributions":[]}');
  const assets = await withStaging(root, async directory => {
    const file = await stageFile(directory, "metadata/contributions.json", bytes);
    const captured = await captureStaged(file, bytes);
    await assertStagingEntries(directory, [file]);
    return new Map([["metadata/contributions.json", captured]]);
  });
  deepEqual(await readdir(root), []);
  const first = readCapturedAsset(assets, "metadata/contributions.json");
  deepEqual(first, bytes); first.fill(0);
  const next = readCapturedAsset(assets, "metadata/contributions.json");
  deepEqual(next, bytes); equal(next.buffer instanceof ArrayBuffer, true);
  if (!(next.buffer instanceof ArrayBuffer)) throw new Error("expected-detachable-buffer");
  const moved = structuredClone(next, { transfer: [next.buffer] });
  equal(next.byteLength, 0); deepEqual(moved, bytes);
  deepEqual(readCapturedAsset(assets, "metadata/contributions.json"), bytes);
  for (const path of ["missing.json", "entry.wasm", "../metadata/contributions.json"]) {
    throws(() => readCapturedAsset(assets, path), (error: unknown) => error instanceof ArtifactError && error.code === "artifact.input");
  }
});

test("changed inert metadata bytes never become a captured asset", async context => {
  const root = await mkdtemp(join(tmpdir(), "ef-inert-metadata-"));
  context.after(() => rm(root, { recursive: true, force: true }));
  const bytes = new TextEncoder().encode('{"schemaVersion":2}');
  for (const altered of [new Uint8Array(bytes.length), new Uint8Array(bytes.length + 1)]) {
    await rejects(withStaging(root, async directory => {
      const file = await stageFile(directory, "metadata/release.json", bytes);
      await writeFile(file, altered);
      return captureStaged(file, bytes);
    }), (error: unknown) => error instanceof ArtifactError && error.code === "artifact.staging");
    deepEqual(await readdir(root), []);
  }
});
