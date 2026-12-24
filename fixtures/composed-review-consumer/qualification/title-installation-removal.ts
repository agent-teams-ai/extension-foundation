import assert from "node:assert/strict";
import { isDeepStrictEqual } from "node:util";
import { createHash } from "node:crypto";
import { constants } from "node:fs";
import { lstat, mkdir, open, readFile, readdir, realpath, rename, rmdir, unlink } from "node:fs/promises";
import { join, resolve } from "node:path";

/** Private trusted TEST root, one writer under the qualification's external flock.
 * Inode checks diagnose custody faults; Node unlink is not atomic against an
 * uncooperative concurrent same-UID writer. This is not an arbitrary-root API.
 */
export interface SyntheticTitleInstallation { readonly installation: string; readonly domainId: string }
const names = ["payload.bin", "settings.json"] as const;
type Name = typeof names[number];
type Identity = { readonly device: string; readonly inode: string };
type FileFact = Identity & { readonly sha256: string };
interface Record extends SyntheticTitleInstallation {
  readonly root: Identity; readonly directory: Identity; readonly files: Readonly<{ [K in Name]: FileFact }>;
}
export interface SyntheticTitleRemovalObligation { readonly record: Record; readonly files: { [K in Name]: "present" | "remove-requested" | "removed" };
  readonly directoryRemovalRequested: boolean; readonly complete: boolean }
const hash = (bytes: Uint8Array | string) => createHash("sha256").update(bytes).digest("hex");
const key = (value: SyntheticTitleInstallation) => hash(JSON.stringify([value.installation, value.domainId]));
const absent = (cause: unknown) => cause instanceof Error && "code" in cause && cause.code === "ENOENT";
const identity = async (path: string, kind: "directory" | "file"): Promise<Identity> => {
  const value = await lstat(path, { bigint: true });
  assert.ok(kind === "directory" ? value.isDirectory() : value.isFile() && value.nlink === 1n, "removal.ownership-debt");
  return { device: value.dev.toString(), inode: value.ino.toString() };
};
const syncDirectory = async (path: string) => { const fd = await open(path, "r"); try { await fd.sync(); } finally { await fd.close(); } };
const create = async (path: string, bytes: string | Uint8Array) => {
  const fd = await open(path, "wx", 0o600); try { await fd.writeFile(bytes); await fd.sync(); } finally { await fd.close(); }
};
const writers = new Set<string>();
async function writeOwned<T>(root: string, value: SyntheticTitleInstallation, run: () => Promise<T>) {
  const owner = resolve(root) + "/" + key(value);
  assert.equal(writers.has(owner), false, "removal.concurrent-writer");
  writers.add(owner); try { return await run(); } finally { writers.delete(owner); }
}
async function trustedDirectory(path: string) {
  const info = await lstat(path);
  assert.ok(info.isDirectory() && info.uid === process.getuid?.() && (info.mode & 0o022) === 0, "removal.untrusted-root");
}
async function paths(root: string, value: SyntheticTitleInstallation) {
  assert.ok(value.installation.startsWith("TEST/") && value.domainId.startsWith("TEST/"), "removal.not-test-identity");
  const base = await realpath(root); assert.equal(base, resolve(root), "removal.root-alias"); await trustedDirectory(base);
  const installations = join(base, "title-installations"), records = join(base, "title-installation-records"), obligations = join(base, "title-removal-obligations");
  for (const path of [installations, records, obligations]) {
    try { await mkdir(path, { mode: 0o700 }); await syncDirectory(base); }
    catch (cause) { if (!(cause instanceof Error && "code" in cause && cause.code === "EEXIST")) throw cause; }
    await identity(path, "directory"); await trustedDirectory(path); assert.equal(await realpath(path), path, "removal.parent-alias");
  }
  return { base, installations, records, obligations, directory: join(installations, key(value)),
    record: join(records, key(value) + ".json"), obligation: join(obligations, key(value) + ".json") };
}
async function readRecord(path: string, expected: SyntheticTitleInstallation): Promise<Record> {
  await identity(path, "file"); const record = JSON.parse(await readFile(path, "utf8")) as Record;
  assert.equal(record.installation, expected.installation, "removal.identity-debt");
  assert.equal(record.domainId, expected.domainId, "removal.identity-debt");
  assert.deepEqual(Object.keys(record.files).sort(), [...names].sort()); return record;
}
async function persist(path: string, directory: string, value: SyntheticTitleRemovalObligation, afterStage?: () => Promise<void>) {
  const next = path + ".next"; await create(next, JSON.stringify(value)); await afterStage?.(); await rename(next, path); await syncDirectory(directory);
}

// The committed record remains authoritative until rename. Under the TEST
// root's exclusive writer lock no filesystem operation follows a staged write
// until rename succeeds. Discard only an intact single-step successor; replay
// from the committed record, which already authorizes each physical effect.
async function discardInterruptedStage(path: string, directory: string, current: SyntheticTitleRemovalObligation) {
  const next = path + ".next";
  let stagedIdentity: Identity;
  try { stagedIdentity = await identity(next, "file"); } catch (cause) { if (absent(cause)) return; throw cause; }
  let staged: unknown;
  const fd = await open(next, constants.O_RDONLY | constants.O_NOFOLLOW);
  try {
    const info = await fd.stat({ bigint: true });
    assert.ok(info.isFile() && info.nlink === 1n && info.dev.toString() === stagedIdentity.device &&
      info.ino.toString() === stagedIdentity.inode, "removal.changed-stage-identity");
    assert.ok(info.size <= BigInt(Buffer.byteLength(JSON.stringify(current)) + 64), "removal.invalid-stage-debt");
    try { staged = JSON.parse(await fd.readFile("utf8")); } catch { throw new Error("removal.invalid-stage-debt"); }
  } finally { await fd.close(); }
  const successors: SyntheticTitleRemovalObligation[] = [];
  if (!current.directoryRemovalRequested && !current.complete) {
    for (const name of names) {
      const state = current.files[name];
      if (state === "present" || state === "remove-requested") {
        successors.push({ ...current, files: { ...current.files, [name]: state === "present" ? "remove-requested" : "removed" } });
        break;
      }
    }
    if (names.every(name => current.files[name] === "removed")) successors.push({ ...current, directoryRemovalRequested: true });
  }
  if (current.directoryRemovalRequested && !current.complete) successors.push({ ...current, complete: true }, current);
  // Older TEST code wrote an identical completed record on repeated recovery.
  if (current.complete) successors.push(current);
  assert.ok(successors.some(value => isDeepStrictEqual(value, staged)), "removal.invalid-stage-debt");
  assert.deepEqual(await identity(next, "file"), stagedIdentity, "removal.changed-stage-identity");
  await unlink(next); await syncDirectory(directory);
}

/** Actual private files; no shared artifact, native resource or user document enters custody. */
export function installSyntheticTitleFiles(root: string, value: SyntheticTitleInstallation, hooks?: { readonly afterFirstFile: () => Promise<void> }) {
  const captured = Object.freeze({ installation: value.installation, domainId: value.domainId });
  const capturedHooks = hooks === undefined ? undefined : Object.freeze({ afterFirstFile: hooks.afterFirstFile });
  return writeOwned(root, captured, () => installOwned(root, captured, capturedHooks));
}
async function installOwned(root: string, value: SyntheticTitleInstallation, hooks?: { readonly afterFirstFile: () => Promise<void> }) {
  const path = await paths(root, value);
  for (const prior of [path.record, path.obligation]) {
    let exists = true; try { await lstat(prior); } catch (cause) { if (!absent(cause)) throw cause; exists = false; }
    assert.equal(exists, false, "removal.installation-identity-already-used");
  }
  await mkdir(path.directory, { mode: 0o700 });
  const directory = await identity(path.directory, "directory");
  const created: { readonly path: string; readonly identity: Identity }[] = [];
  const createOwned = async (target: string, bytes: string | Uint8Array) => {
    const fd = await open(target, "wx", 0o600);
    try {
      const stat = await fd.stat({ bigint: true });
      created.push({ path: target, identity: { device: stat.dev.toString(), inode: stat.ino.toString() } });
      await fd.writeFile(bytes); await fd.sync();
    } finally { await fd.close(); }
  };
  try {
    await syncDirectory(path.installations);
    const files = { "payload.bin": Buffer.from("TEST synthetic title payload " + value.installation),
      "settings.json": Buffer.from(JSON.stringify({ installation: value.installation, domainId: value.domainId, label: "Synthetic personal Title" })) };
    const facts = {} as { [K in Name]: FileFact };
    for (const name of names) {
      await createOwned(join(path.directory, name), files[name]);
      facts[name] = { ...await identity(join(path.directory, name), "file"), sha256: hash(files[name]) };
      if (name === "payload.bin") await hooks?.afterFirstFile();
    }
    await syncDirectory(path.directory);
    const record: Record = { ...value, root: await identity(path.base, "directory"), directory, files: facts };
    await createOwned(path.record, JSON.stringify(record)); await syncDirectory(path.records);
    return { record, directory: path.directory, obligationPath: path.obligation };
  } catch (cause) {
    try {
      for (const file of created.toReversed()) {
        assert.deepEqual(await identity(file.path, "file"), file.identity, "removal.install-rollback-identity-debt");
        await unlink(file.path);
      }
      assert.deepEqual(await identity(path.directory, "directory"), directory, "removal.install-rollback-directory-debt");
      await rmdir(path.directory); await syncDirectory(path.installations); await syncDirectory(path.records);
    } catch (cleanup) { throw new AggregateError([cause, cleanup], "Synthetic installation failed; rollback retains custody debt"); }
    throw cause;
  }
}

/** Durable intent precedes disable and every physical request. No LMU head is stored here. */
export function requestSyntheticTitleRemoval(root: string, value: SyntheticTitleInstallation) {
  const captured = Object.freeze({ installation: value.installation, domainId: value.domainId });
  return writeOwned(root, captured, () => requestOwned(root, captured));
}
async function requestOwned(root: string, value: SyntheticTitleInstallation) {
  const path = await paths(root, value); const record = await readRecord(path.record, value);
  assert.deepEqual(await identity(path.base, "directory"), record.root); assert.deepEqual(await identity(path.directory, "directory"), record.directory);
  const obligation: SyntheticTitleRemovalObligation = { record, files: { "payload.bin": "present", "settings.json": "present" }, directoryRemovalRequested: false, complete: false };
  await create(path.obligation, JSON.stringify(obligation)); await syncDirectory(path.obligations); return obligation;
}

export async function inspectSyntheticTitleFiles(root: string, value: SyntheticTitleInstallation) {
  const path = await paths(root, value); const record = await readRecord(path.record, value);
  assert.deepEqual(await identity(path.base, "directory"), record.root); assert.deepEqual(await identity(path.directory, "directory"), record.directory);
  assert.deepEqual((await readdir(path.directory)).sort(), [...names].sort());
  for (const name of names) { assert.deepEqual(await identity(join(path.directory, name), "file"), { device: record.files[name].device, inode: record.files[name].inode });
    assert.equal(hash(await readFile(join(path.directory, name))), record.files[name].sha256); } return record;
}

/** After actual LMU disable/close; ambiguity preserves an unresolved obligation. */
export function recoverSyntheticTitleRemoval(root: string, value: SyntheticTitleInstallation, disabled: boolean,
  hooks?: { readonly afterStage: () => Promise<void>; readonly afterDirectoryIntent?: () => Promise<void> }) {
  const captured = Object.freeze({ installation: value.installation, domainId: value.domainId });
  const afterStage = hooks?.afterStage;
  const afterDirectoryIntent = hooks?.afterDirectoryIntent;
  return writeOwned(root, captured, () => recoverOwned(root, captured, disabled, afterStage, afterDirectoryIntent));
}
async function recoverOwned(root: string, value: SyntheticTitleInstallation, disabled: boolean, afterStage?: () => Promise<void>,
  afterDirectoryIntent?: () => Promise<void>) {
  assert.equal(disabled, true, "removal.enabled-ingress"); const path = await paths(root, value); const record = await readRecord(path.record, value);
  await identity(path.obligation, "file"); const obligation = JSON.parse(await readFile(path.obligation, "utf8")) as SyntheticTitleRemovalObligation;
  assert.deepEqual(obligation.record, record, "removal.changed-obligation"); assert.deepEqual(Object.keys(obligation.files).sort(), [...names].sort());
  assert.equal(typeof obligation.directoryRemovalRequested, "boolean"); assert.equal(typeof obligation.complete, "boolean");
  if (obligation.directoryRemovalRequested) assert.ok(names.every(name => obligation.files[name] === "removed"), "removal.invalid-progress");
  if (obligation.complete) assert.equal(obligation.directoryRemovalRequested, true, "removal.invalid-completion");
  assert.deepEqual(await identity(path.base, "directory"), record.root);
  for (const name of names) assert.ok(obligation.files[name] === "present" || obligation.files[name] === "remove-requested" || obligation.files[name] === "removed", "removal.invalid-progress");
  let directory: Identity | undefined;
  try { directory = await identity(path.directory, "directory"); } catch (cause) { if (!absent(cause)) throw cause; }
  if (directory === undefined) {
    assert.equal(obligation.directoryRemovalRequested, true, "removal.unrequested-missing-directory"); assert.ok(names.every(name => obligation.files[name] === "removed"));
    await discardInterruptedStage(path.obligation, path.obligations, obligation);
  } else {
    assert.equal(obligation.complete, false, "removal.completed-directory-debt");
    assert.deepEqual(directory, record.directory, "removal.changed-directory");
    assert.ok((await readdir(path.directory)).every(name => names.includes(name as Name)), "removal.foreign-file-debt");
    // Validate all remaining custody before the first physical effect.
    for (const name of names) {
      const state = obligation.files[name]; assert.ok(state === "present" || state === "remove-requested" || state === "removed"); let fact: Identity | undefined;
      try { fact = await identity(join(path.directory, name), "file"); } catch (cause) { if (!absent(cause)) throw cause; }
      if (fact === undefined) assert.ok(state === "remove-requested" || state === "removed", "removal.unrequested-missing-file");
      else { assert.notEqual(state, "removed", "removal.recreated-file-debt"); assert.deepEqual(fact, { device: record.files[name].device, inode: record.files[name].inode }, "removal.changed-file-identity");
        assert.equal(hash(await readFile(join(path.directory, name))), record.files[name].sha256, "removal.changed-file-debt"); }
    }
    await discardInterruptedStage(path.obligation, path.obligations, obligation);
    for (const name of names) {
      if (obligation.files[name] === "removed") continue;
      if (obligation.files[name] === "present") { obligation.files[name] = "remove-requested"; await persist(path.obligation, path.obligations, obligation, afterStage); }
      assert.deepEqual(await identity(path.directory, "directory"), record.directory, "removal.changed-directory");
      try {
        assert.deepEqual(await identity(join(path.directory, name), "file"), { device: record.files[name].device, inode: record.files[name].inode }, "removal.changed-file-identity");
        assert.equal(hash(await readFile(join(path.directory, name))), record.files[name].sha256, "removal.changed-file-debt");
      } catch (cause) { if (!absent(cause)) throw cause; }
      try { await unlink(join(path.directory, name)); } catch (cause) { if (!absent(cause)) throw cause; }
      await syncDirectory(path.directory); obligation.files[name] = "removed"; await persist(path.obligation, path.obligations, obligation, afterStage);
    }
    if (!obligation.directoryRemovalRequested) await persist(path.obligation, path.obligations, { ...obligation, directoryRemovalRequested: true }, afterStage);
    await afterDirectoryIntent?.();
    assert.deepEqual(await identity(path.directory, "directory"), record.directory, "removal.changed-directory");
    await rmdir(path.directory); await syncDirectory(path.installations);
  }
  // Reconcile an already-absent directory durably before completing its intent.
  await syncDirectory(path.installations);
  if (obligation.complete) return obligation;
  const completed = { ...obligation, directoryRemovalRequested: true, complete: true };
  await persist(path.obligation, path.obligations, completed, afterStage); return completed;
}
