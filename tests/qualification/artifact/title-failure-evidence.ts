import assert from "node:assert/strict";
import { lstat, mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { isAbsolute, join, relative, sep } from "node:path";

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
  if (scratch === ".." || scratch.startsWith(".." + sep) || isAbsolute(scratch) || !scratch.endsWith(`title-${value.operationId}`)) return undefined;
  // Reconstruct exact allowlisted fields; unknown keys (including secrets) are never copied.
  return {schemaVersion: 1, operationId: value.operationId, operation: value.operation,
    containerName: value.containerName, imageId: value.imageId, scratchDirectory: value.scratchDirectory};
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
        const stat = await lstat(file);
        if (!stat.isFile() || stat.isSymbolicLink() || stat.size > 4096) { refused++; continue; }
        const record = cleanupRecord(JSON.parse(await readFile(file, "utf8")), root);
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
