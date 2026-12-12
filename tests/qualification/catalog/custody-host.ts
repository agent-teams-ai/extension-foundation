import { createHash, randomUUID } from "node:crypto";
import { writeSync } from "node:fs";
import { copyFile, lstat, mkdir, open, readFile, readdir, rename, rm } from "node:fs/promises";
import { dirname, join } from "node:path";
import { exit, pid } from "node:process";
import { CatalogRefusal, type CatalogCheckpoint, type CatalogFailure, type CatalogSourceDescriptor } from "@extension-foundation/catalog";
import { bootstrapCatalogCache, readCatalog } from "@extension-foundation/node-catalog";

// TEST Host custody only: one protected writer and an independent control directory.
// Atomic rename and file sync qualify the exercised process exits, not power loss.
interface FileEntry { readonly path: string; readonly digest: string; readonly size: number }
interface Receipt {
  readonly operationId: string;
  readonly status: "accepted" | "refused";
  readonly publication: number;
  readonly previousCheckpoint: CatalogCheckpoint | null;
  readonly checkpoint: CatalogCheckpoint | null;
  readonly reason?: CatalogFailure;
}
interface HostRecord {
  readonly schemaVersion: 1;
  readonly authorityId: string;
  readonly bootstrapRootDigest: string;
  readonly epoch: number;
  readonly publications: number;
  readonly checkpoint: CatalogCheckpoint | null;
  readonly cache: readonly FileEntry[];
  readonly receipts: readonly Receipt[];
}
interface HighWater {
  readonly authorityId: string;
  readonly bootstrapRootDigest: string;
  readonly epoch: number;
  readonly recordDigest: string;
}
interface LockIdentity {
  readonly token: string;
  readonly processId: number;
  readonly operationId: string;
  readonly stateDirectory: string;
}
interface Journal {
  readonly stage: "bootstrap" | "refreshing" | "sealed";
  readonly operationId: string;
  readonly stateDirectory: string;
  readonly previousRecordDigest?: string;
  readonly candidate?: HostRecord;
}
export interface CustodyInput {
  readonly source: CatalogSourceDescriptor;
  readonly stateDirectory: string;
  readonly controlDirectory: string;
  readonly operationId: string;
  readonly mode: "initialize" | "refresh" | "backup" | "restore";
  readonly bootstrap?: readonly number[];
  readonly backupDirectory?: string;
  readonly failpoint?: "before-cache" | "after-seal" | "after-publication" | "partial-bootstrap" | "unsealed-refresh";
  readonly expectedTimestampVersion?: number;
  readonly refreshPauseWitness?: string;
  readonly hold?: { readonly ready: string; readonly release: string };
}
export class CustodyRefusal extends Error {
  constructor(readonly reason: "writer-busy" | "recovery-required" | "wrong-custody" | "inventory-mismatch" | "backup-stale") {
    super(reason); this.name = "CustodyRefusal";
  }
}
const object = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === "object" && !Array.isArray(value);
const digest = (value: Uint8Array | string): string => "sha256:" + createHash("sha256").update(value).digest("hex");
const bytes = (value: object): Buffer => Buffer.from(JSON.stringify(value));
const same = (left: unknown, right: unknown): boolean => JSON.stringify(left) === JSON.stringify(right);
const refuse = (reason: ConstructorParameters<typeof CustodyRefusal>[0]): never => { throw new CustodyRefusal(reason); };
export const custodyProcess = { processId: pid, publicRoots: [import.meta.resolve("@extension-foundation/catalog"),
  import.meta.resolve("@extension-foundation/node-catalog")] };

async function optional(path: string): Promise<Buffer | undefined> {
  try { return await readFile(path); } catch (error) {
    if (object(error) && error.code === "ENOENT") return undefined;
    return refuse("recovery-required");
  }
}
function json(value: Buffer | undefined): unknown {
  if (value === undefined || value.length > 65_536) return refuse("recovery-required");
  try { return JSON.parse(value.toString("utf8")); } catch { return refuse("recovery-required"); }
}
function record(value: unknown, source: CatalogSourceDescriptor): HostRecord {
  if (!object(value) || value.schemaVersion !== 1 || !Number.isSafeInteger(value.epoch) || typeof value.epoch !== "number" || value.epoch < 0 ||
      !Number.isSafeInteger(value.publications) || typeof value.publications !== "number" || value.publications < 0 ||
      !Array.isArray(value.cache) || value.cache.length > 128 || !Array.isArray(value.receipts) || value.receipts.length > 32) return refuse("recovery-required");
  if (value.authorityId !== source.authorityId || value.bootstrapRootDigest !== source.bootstrapRootDigest) return refuse("wrong-custody");
  return value as unknown as HostRecord;
}
function water(value: unknown, source: CatalogSourceDescriptor): HighWater {
  if (!object(value) || typeof value.recordDigest !== "string" || !/^sha256:[0-9a-f]{64}$/u.test(value.recordDigest) ||
      typeof value.epoch !== "number" || !Number.isSafeInteger(value.epoch) || value.epoch < 0) return refuse("recovery-required");
  if (value.authorityId !== source.authorityId || value.bootstrapRootDigest !== source.bootstrapRootDigest) return refuse("wrong-custody");
  return value as unknown as HighWater;
}
async function atomic(path: string, value: object): Promise<void> {
  const pending = path + ".pending";
  const handle = await open(pending, "wx", 0o600);
  try { await handle.writeFile(bytes(value)); await handle.sync(); } finally { await handle.close(); }
  await rename(pending, path);
}
async function inventory(directory: string, roots: readonly string[]): Promise<readonly FileEntry[]> {
  const entries: FileEntry[] = [];
  let total = 0;
  const visit = async (path: string): Promise<void> => {
    const absolute = join(directory, path);
    const stat = await lstat(absolute);
    if (stat.isSymbolicLink()) return refuse("inventory-mismatch");
    if (stat.isDirectory()) {
      const children = await readdir(absolute);
      if (children.length > 128) return refuse("inventory-mismatch");
      for (const child of children.sort()) await visit(path + "/" + child);
      return;
    }
    if (!stat.isFile() || stat.size > 1_048_576 || entries.length >= 128) return refuse("inventory-mismatch");
    const content = await readFile(absolute);
    total += content.length;
    if (total > 4_194_304 || content.length !== stat.size) return refuse("inventory-mismatch");
    entries.push({ path, digest: digest(content), size: content.length });
  };
  for (const root of roots) {
    try { await lstat(join(directory, root)); } catch (error) {
      if (object(error) && error.code === "ENOENT") continue;
      return refuse("inventory-mismatch");
    }
    await visit(root);
  }
  return entries.sort((a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0);
}
const cacheInventory = (directory: string): Promise<readonly FileEntry[]> => inventory(directory, ["metadata", "targets"]);
async function savedInventory(directory: string, backup: boolean): Promise<readonly FileEntry[]> {
  const allowed = new Set(["record.json", "metadata", "targets", ...(backup ? ["inventory.json"] : [])]);
  if (!(await readdir(directory)).every(name => allowed.has(name))) return refuse("inventory-mismatch");
  return inventory(directory, ["record.json", "metadata", "targets"]);
}
function interrupt(lock: LockIdentity, failpoint: CustodyInput["failpoint"]): never {
  writeSync(1, JSON.stringify({ ...custodyProcess, status: "interrupted", failpoint, lock }));
  exit(86); // Deliberately bypass finally; the supervising driver must observe this exact exit.
}
const pause = (): Promise<void> => new Promise(resolve => setTimeout(resolve, 10));

/** Only this installed TEST Host writes its record/control state. TUF owns its live cache. */
export async function runCustody(input: CustodyInput) {
  await mkdir(input.controlDirectory, { recursive: true, mode: 0o700 });
  const lockPath = join(input.controlDirectory, "writer.lock");
  const recordPath = join(input.stateDirectory, "record.json");
  const waterPath = join(input.controlDirectory, "high-water.json");
  const journalPath = join(input.controlDirectory, "pending.json");
  const lock: LockIdentity = { token: randomUUID(), processId: pid, operationId: input.operationId, stateDirectory: input.stateDirectory };
  let held;
  try { held = await open(lockPath, "wx", 0o600); } catch (error) {
    if (object(error) && error.code === "EEXIST") return refuse("writer-busy");
    throw error;
  }
  await held.writeFile(bytes(lock)); await held.sync(); await held.close();
  const read = (previous: CatalogCheckpoint | null) => readCatalog({ source: input.source,
    metadataDirectory: join(input.stateDirectory, "metadata"), targetDirectory: join(input.stateDirectory, "targets"), now: () => new Date() }, previous ?? undefined);
  const journal = (stage: Journal["stage"]): Journal => ({ stage, operationId: input.operationId, stateDirectory: input.stateDirectory });
  const publish = async (candidate: HostRecord): Promise<void> => {
    await atomic(waterPath, { authorityId: candidate.authorityId, bootstrapRootDigest: candidate.bootstrapRootDigest,
      epoch: candidate.epoch, recordDigest: digest(bytes(candidate)) });
    await atomic(recordPath, candidate);
    if (input.failpoint === "after-publication") interrupt(lock, input.failpoint);
    await rm(journalPath);
  };
  const completed = (value: HostRecord, receipt: Receipt, replayed: boolean, recovered: boolean) =>
    ({ status: "completed", epoch: value.epoch, publications: value.publications, receipt, replayed, recovered });
  try {
    // No record or high-water read occurs before the authority-wide exclusive lock.
    const pendingBytes = await optional(journalPath);
    const waterBytes = await optional(waterPath);
    if (input.mode === "initialize") {
      await mkdir(input.stateDirectory, { recursive: true, mode: 0o700 });
      if (pendingBytes !== undefined || waterBytes !== undefined || (await readdir(input.stateDirectory)).length !== 0 || input.bootstrap === undefined) {
        return refuse("recovery-required");
      }
      await atomic(journalPath, journal("bootstrap"));
      bootstrapCatalogCache(input.source, join(input.stateDirectory, "metadata"), Uint8Array.from(input.bootstrap));
      if (input.failpoint === "partial-bootstrap") interrupt(lock, input.failpoint);
      const initial: HostRecord = { schemaVersion: 1, authorityId: input.source.authorityId, bootstrapRootDigest: input.source.bootstrapRootDigest,
        epoch: 0, publications: 0, checkpoint: null, cache: await cacheInventory(input.stateDirectory), receipts: [] };
      await publish(initial);
      return { status: "initialized", epoch: 0 };
    }
    if (pendingBytes !== undefined) {
      const pending = json(pendingBytes);
      if (!object(pending) || pending.stage !== "sealed" || pending.operationId !== input.operationId ||
          pending.stateDirectory !== input.stateDirectory || input.mode !== "refresh") return refuse("recovery-required");
      const candidate = record(pending.candidate, input.source);
      const high = water(json(waterBytes), input.source);
      const currentBytes = await optional(recordPath);
      const current = record(json(currentBytes), input.source);
      const candidateDigest = digest(bytes(candidate));
      const alreadyPublished = digest(currentBytes!) === candidateDigest && high.recordDigest === candidateDigest && high.epoch === candidate.epoch;
      if (!alreadyPublished && (digest(currentBytes!) !== pending.previousRecordDigest || candidate.epoch !== current.epoch + 1 ||
          !(high.recordDigest === digest(currentBytes!) && high.epoch === current.epoch || high.recordDigest === candidateDigest && high.epoch === candidate.epoch))) {
        return refuse("recovery-required");
      }
      if (!same(await cacheInventory(input.stateDirectory), candidate.cache)) return refuse("inventory-mismatch");
      const receipt = candidate.receipts.at(-1);
      if (receipt?.operationId !== input.operationId) return refuse("recovery-required");
      if (alreadyPublished) {
        await rm(journalPath);
        return completed(current, receipt, true, false);
      }
      if (receipt.status === "accepted") {
        // A crash while re-verifying is unsealed again, never permission to roll back the cache.
        await atomic(journalPath, journal("refreshing"));
        const verified = await read(candidate.checkpoint);
        if (!same(verified.checkpoint, candidate.checkpoint) || !same(await cacheInventory(input.stateDirectory), candidate.cache)) return refuse("recovery-required");
        await atomic(journalPath, { ...pending, stage: "sealed" });
      }
      await publish(candidate);
      return completed(candidate, receipt, false, true);
    }
    const high = water(json(waterBytes), input.source);
    if (input.mode === "restore") {
      if (input.backupDirectory === undefined) return refuse("recovery-required");
      await mkdir(input.stateDirectory, { recursive: true, mode: 0o700 });
      if ((await readdir(input.stateDirectory)).length !== 0) return refuse("recovery-required");
      const savedBytes = await optional(join(input.backupDirectory, "record.json"));
      const saved = record(json(savedBytes), input.source);
      if (saved.epoch < high.epoch) return refuse("backup-stale");
      if (saved.epoch !== high.epoch || digest(savedBytes!) !== high.recordDigest) return refuse("inventory-mismatch");
      // A fresh restore must reverify; a historical refresh receipt cannot stand in for that read.
      if (saved.receipts.some(receipt => receipt.operationId === input.operationId)) return refuse("recovery-required");
      const files = await savedInventory(input.backupDirectory, true);
      if (!same(json(await optional(join(input.backupDirectory, "inventory.json"))), files) ||
          !same(await cacheInventory(input.backupDirectory), saved.cache)) return refuse("inventory-mismatch");
      await atomic(journalPath, journal("refreshing"));
      for (const file of files) {
        const destination = join(input.stateDirectory, file.path);
        await mkdir(dirname(destination), { recursive: true, mode: 0o700 });
        await copyFile(join(input.backupDirectory, file.path), destination);
      }
      await rm(journalPath); // Exact copied record/cache are now bound to the independent high-water.
    }
    const currentBytes = await optional(recordPath);
    const current = record(json(currentBytes), input.source);
    if (high.epoch !== current.epoch || high.recordDigest !== digest(currentBytes!)) return refuse("recovery-required");
    if (!same(await cacheInventory(input.stateDirectory), current.cache)) return refuse("inventory-mismatch");
    if (input.mode === "backup") {
      if (input.backupDirectory === undefined || current.receipts.at(-1)?.status !== "accepted") return refuse("recovery-required");
      await mkdir(input.backupDirectory, { mode: 0o700 });
      const files = await savedInventory(input.stateDirectory, false);
      for (const file of files) {
        const destination = join(input.backupDirectory, file.path);
        await mkdir(dirname(destination), { recursive: true, mode: 0o700 });
        await copyFile(join(input.stateDirectory, file.path), destination);
      }
      await atomic(join(input.backupDirectory, "inventory.json"), files);
      return { status: "backed-up", epoch: current.epoch, checkpoint: current.checkpoint, files: files.length };
    }
    const previousReceipt = current.receipts.find(receipt => receipt.operationId === input.operationId);
    if (previousReceipt !== undefined) return completed(current, previousReceipt, true, false);
    if (current.receipts.length >= 32) return refuse("recovery-required");
    if (input.failpoint === "before-cache") interrupt(lock, input.failpoint);
    if (input.hold !== undefined) {
      await atomic(input.hold.ready, { lock, epoch: current.epoch });
      let released = false;
      for (let turn = 0; turn < 500; turn++) {
        if (await optional(input.hold.release) !== undefined) { released = true; break; }
        await pause();
      }
      if (!released) return refuse("recovery-required");
    }
    await atomic(journalPath, journal("refreshing"));
    let watching = true;
    const watch = async (): Promise<never> => {
      for (let turn = 0; turn < 400 && watching; turn++) {
        const timestamp = await optional(join(input.stateDirectory, "metadata/timestamp.json"));
        if (timestamp !== undefined) {
          try {
            const value: unknown = JSON.parse(timestamp.toString("utf8"));
            if (object(value) && object(value.signed) && value.signed.version === input.expectedTimestampVersion &&
                input.refreshPauseWitness !== undefined && await optional(input.refreshPauseWitness) !== undefined) interrupt(lock, "unsealed-refresh");
          } catch { /* An upstream write may be in progress; do not interpret partial bytes as trust. */ }
        }
        await pause();
      }
      return refuse("recovery-required");
    };
    let receipt: Receipt;
    try {
      const facts = await (input.failpoint === "unsealed-refresh" ? Promise.race([read(current.checkpoint), watch()]) : read(current.checkpoint));
      receipt = { operationId: input.operationId, status: "accepted", publication: current.publications + 1,
        previousCheckpoint: current.checkpoint, checkpoint: facts.checkpoint };
    } catch (error) {
      if (!(error instanceof CatalogRefusal)) throw error;
      receipt = { operationId: input.operationId, status: "refused", publication: current.publications,
        previousCheckpoint: current.checkpoint, checkpoint: current.checkpoint, reason: error.reason };
    } finally { watching = false; }
    const candidate: HostRecord = { ...current, epoch: current.epoch + 1, publications: receipt.publication,
      checkpoint: receipt.checkpoint, cache: await cacheInventory(input.stateDirectory), receipts: [...current.receipts, receipt] };
    await atomic(journalPath, { ...journal("sealed"), previousRecordDigest: digest(currentBytes!), candidate });
    if (input.failpoint === "after-seal") interrupt(lock, input.failpoint);
    await publish(candidate);
    return completed(candidate, receipt, false, false);
  } finally {
    const actual = await optional(lockPath);
    if (actual === undefined || !same(json(actual), lock)) return refuse("recovery-required");
    await rm(lockPath);
  }
}
