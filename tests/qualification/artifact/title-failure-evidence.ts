import assert from "node:assert/strict";
import { constants, type BigIntStats } from "node:fs";
import { lstat, mkdir, open, readdir, writeFile } from "node:fs/promises";
import { basename, isAbsolute, join, relative, sep } from "node:path";

// Closed paths owned by this TEST campaign. Never scan publisher directories,
// databases, input configs, capability files, browser profiles or source trees.
const journals = ["isolated-title-journal", "title-role-compilation/journal",
  "title-history-state/native-journal", "title-r6-state/journal", "title-provider-removal-journal",
  "title-kit-qualification/cleanup-journal", "title-kit-qualification/owner-cancellation/cleanup-journal",
  "title-kit-qualification/author-boundaries/journal", "title-kit-qualification/snapshot-race/cleanup-journal"] as const;
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/u;
const object = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === "object" && !Array.isArray(value);
async function directory(root: string, path: string): Promise<boolean> {
  let current = root;
  for (const component of path.split("/")) {
    current = join(current, component);
    try { const s = await lstat(current); if (!s.isDirectory() || s.isSymbolicLink()) return false; }
    catch (error: unknown) { if (object(error) && error.code === "ENOENT") return false; throw error; }
  }
  return true;
}
function cleanupRecord(value: unknown, root: string) {
  if (!object(value) || value.schemaVersion !== 1 || typeof value.operationId !== "string" || !uuid.test(value.operationId)
    || (value.operation !== "compile" && value.operation !== "execute") || typeof value.imageId !== "string" || !/^sha256:[a-f0-9]{64}$/u.test(value.imageId)
    || value.containerName !== `ef-title-run-test-${value.operationId}` || typeof value.scratchDirectory !== "string" || !isAbsolute(value.scratchDirectory)) return undefined;
  const scratch = relative(root, value.scratchDirectory);
  if (scratch === ".." || scratch.startsWith(".." + sep) || isAbsolute(scratch) || basename(scratch) !== `title-${value.operationId}`) return undefined;
  // Reconstruct exact allowlisted fields; unknown keys (including secrets) are never copied.
  return {schemaVersion: 1, operationId: value.operationId, operation: value.operation,
    containerName: value.containerName, imageId: value.imageId, scratchDirectory: value.scratchDirectory};
}
function sameFile(left: BigIntStats, right: BigIntStats): boolean {
  return right.isFile() && !right.isSymbolicLink() && left.dev === right.dev && left.ino === right.ino
    && left.size === right.size && left.nlink === right.nlink && left.mtimeNs === right.mtimeNs && left.ctimeNs === right.ctimeNs;
}
async function capturedJson(file: string): Promise<unknown> {
  const before = await lstat(file, {bigint: true});
  if (!before.isFile() || before.isSymbolicLink() || before.size > 4096n) return undefined;
  // This is a trusted Host-owned TEST directory, not a guest-writable tree.
  // Capture a bounded descriptor snapshot anyway; platforms without NOFOLLOW
  // still verify the opened identity before reading any content.
  const handle = await open(file, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
  try {
    if (!sameFile(before, await handle.stat({bigint: true}))) return undefined;
    const bytes = Buffer.alloc(4097);
    const {bytesRead} = await handle.read(bytes, 0, bytes.length, 0);
    if (bytesRead > 4096 || bytesRead !== Number(before.size)
      || !sameFile(before, await handle.stat({bigint: true}))
      || !sameFile(before, await lstat(file, {bigint: true}))) return undefined;
    return JSON.parse(bytes.subarray(0, bytesRead).toString("utf8"));
  } finally { await handle.close(); }
}
/** Failure-only audit snapshot, not recovery or cleanup authority. */
export async function retainTitleFailureEvidence(root: string, artifacts: string): Promise<string> {
  assert.ok(isAbsolute(root) && isAbsolute(artifacts));
  const observations = [];
  for (const path of journals) for (const state of ["pending", "settled"] as const) {
    const child = `${path}/${state}`;
    if (!await directory(root, child)) continue;
    const names = (await readdir(join(root, child))).sort();
    const records = [];
    let refused = 0;
    for (const name of names.slice(0, 128)) {
      if (!name.endsWith(".json") || !uuid.test(name.slice(0, -5))) { refused++; continue; }
      const file = join(root, child, name);
      try {
        const record = cleanupRecord(await capturedJson(file), root);
        if (record === undefined || record.operationId !== name.slice(0, -5)) { refused++; continue; }
        records.push(record);
      } catch { refused++; }
    }
    observations.push({path, state, count: names.length, omitted: Math.max(0, names.length - 128), refused, records});
  }
  await mkdir(artifacts, {recursive: true});
  const destination = join(artifacts, "title-failure-diagnostics.json");
  await writeFile(destination, JSON.stringify({schemaVersion: 1, status: "packed-title-incomplete", observations}, null, 2), {flag: "wx", mode: 0o600});
  return destination;
}
