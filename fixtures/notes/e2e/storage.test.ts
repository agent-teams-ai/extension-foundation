import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { packageDigest } from "@extension-foundation/core";
import type { Manifest, PackageContents } from "@extension-foundation/core";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { createMemoryHistory, storageChecks } from "@extension-foundation/host/testing";
import { faulty } from "../src/faults.ts";
import { closeDatabase, openDatabase } from "../src/db/orm.ts";
import { pluginFiles } from "../src/db/plugin-files.ts";
import { notesIn } from "../src/db/notes.ts";
import { pluginStorage } from "../src/db/plugin-storage.ts";

const temporary = (): string => mkdtempSync(join(tmpdir(), "ef-notes-"));

const checks = storageChecks(async () => {
  const data = temporary();
  const orm = await openDatabase(data);
  return {
    storage: pluginStorage(orm),
    async dispose() {
      await closeDatabase(orm);
      rmSync(data, { recursive: true, force: true });
    },
  };
});
for (const check of checks) test("SQLite storage: " + check.name, check.run);

const encode = (text: string): Uint8Array => new TextEncoder().encode(text);
const sha = (data: string | Uint8Array): string => createHash("sha256").update(data).digest("hex");
const payload = encode("export default 'run';\n");
const manifest: Manifest = {
  format: 1, id: "acme/test", version: "1.0.0", title: "Test", builtWith: "0.2.0",
  contributes: [], needs: [], opens: { places: [], items: [], operations: [], events: [] },
  requires: [], state: [], settings: [], environment: [],
  files: [{ path: "logic/run.js", digest: `sha256:${sha(payload)}`, size: payload.length, purpose: "logic" }],
};
const digest = packageDigest(manifest, sha);
const contents = (): PackageContents => ({ digest, manifest, files: new Map([["logic/run.js", Uint8Array.from(payload)]]) });
const tuple = { packageDigest: digest, path: "logic/run.js", fileDigest: manifest.files[0]!.digest, size: payload.length };

async function withFiles(body: (data: string, store: ReturnType<typeof pluginFiles>, orm: Awaited<ReturnType<typeof openDatabase>>) => Promise<void>): Promise<void> {
  const data = temporary();
  const orm = await openDatabase(data);
  try { await body(data, pluginFiles(data, orm), orm); }
  finally { await closeDatabase(orm); rmSync(data, { recursive: true, force: true }); }
}

test("plugin files: verified resource is detached and needs no import", () => withFiles(async (data, store) => {
  const given = contents();
  const writing = store.put(given);
  given.files.get("logic/run.js")![0] = 0;
  await writing;
  await store.put(contents());
  const read = await store.read(tuple, new AbortController().signal);
  assert.deepEqual(read, payload);
  read[0] = 0;
  assert.deepEqual(await store.read(tuple, new AbortController().signal), payload);
  const loaded = await store.load(digest, "logic/run.js") as { readonly default: string };
  assert.equal(loaded.default, "run");
  assert.deepEqual(readdirSync(join(data, "plugins")), [digest.slice(7)]);
  await store.remove(digest);
  await assert.rejects(store.read(tuple, new AbortController().signal), { code: "resource-unavailable" });
}));

test("plugin resources reject wrong identity, corruption, cancellation and absent rows", () => withFiles(async (_data, store) => {
  await assert.rejects(store.read(tuple, new AbortController().signal), { code: "resource-unavailable" });
  await store.put(contents());
  for (const bad of [
    { ...tuple, packageDigest: "sha256:" + "b".repeat(64) },
    { ...tuple, path: "../run.js" }, { ...tuple, fileDigest: "sha256:" + "b".repeat(64) },
    { ...tuple, size: tuple.size + 1 }, { ...tuple, size: 5 * 1024 * 1024 + 1 },
  ]) await assert.rejects(store.read(bad, new AbortController().signal), { code: "resource-unavailable" });
  const abort = new AbortController(); abort.abort();
  await assert.rejects(store.read(tuple, abort.signal));
  const changed = contents(); changed.files.get("logic/run.js")![0] = 0;
  await assert.rejects(store.put(changed), { code: "resource-unavailable" });
  assert.deepEqual(await store.read(tuple, new AbortController().signal), payload);
}));

test("fault injection refuses resource reads without falling back to code", () => withFiles(async (_data, files) => {
  await files.put(contents());
  const injected = faulty({ files, history: createMemoryHistory() }, "read");
  await assert.rejects(injected.files.read(tuple, new AbortController().signal), { code: "resource-unavailable" });
  assert.deepEqual(await files.read(tuple, new AbortController().signal), payload);
}));

test("plugin resources reject corrupt storage and transaction failure preserves the previous set", () => withFiles(async (_data, store, orm) => {
  await store.put(contents());
  const db = await orm.em.getConnection().getNativeClient();
  db.exec("CREATE TRIGGER refuse_resource BEFORE INSERT ON resource_file BEGIN SELECT RAISE(ABORT, 'refused'); END");
  await assert.rejects(store.put(contents()));
  assert.deepEqual(await store.read(tuple, new AbortController().signal), payload);
  db.exec("DROP TRIGGER refuse_resource");
  db.prepare("UPDATE resource_file SET bytes = ? WHERE digest = ? AND path = ?").run(Buffer.alloc(payload.length), digest, tuple.path);
  await assert.rejects(store.read(tuple, new AbortController().signal), { code: "resource-unavailable" });
}));

test("plugin resources refuse a non-BLOB storage value", () => withFiles(async (_data, store, orm) => {
  await store.put(contents());
  const db = await orm.em.getConnection().getNativeClient();
  db.prepare("UPDATE resource_file SET bytes = ? WHERE digest = ? AND path = ?").run("x".repeat(payload.length), digest, tuple.path);
  await assert.rejects(store.read(tuple, new AbortController().signal), { code: "resource-unavailable" });
}));

test("plugin resources read a valid BLOB at the exact size limit", () => withFiles(async (_data, store) => {
  const bytes = new Uint8Array(5 * 1024 * 1024);
  const bounded: Manifest = { ...manifest, files: [{ path: "views/max.bin", digest: `sha256:${sha(bytes)}`, size: bytes.length, purpose: "view" }] };
  const boundedDigest = packageDigest(bounded, sha);
  await store.put({ digest: boundedDigest, manifest: bounded, files: new Map([["views/max.bin", bytes]]) });
  const file = { packageDigest: boundedDigest, path: "views/max.bin", fileDigest: bounded.files[0]!.digest, size: bytes.length };
  const read = await store.read(file, new AbortController().signal);
  assert.equal(read.length, bytes.length);
  assert.deepEqual(read, bytes);
  assert.notEqual(read.buffer, bytes.buffer);
}));

test("verified resources survive a reopen without backfilling missing rows", async () => {
  const data = temporary();
  let orm = await openDatabase(data);
  try {
    await pluginFiles(data, orm).put(contents());
    await pluginStorage(orm).save({ kind: "state", key: "kept", value: { text: "preserve" }, expected: "absent" });
    const note = { project: "legacy", title: "Kept note", text: "Preserve this note" };
    const { id } = await notesIn(orm).add(note);
    await closeDatabase(orm);
    orm = await openDatabase(data);
    const store = pluginFiles(data, orm);
    assert.deepEqual(await store.read(tuple, new AbortController().signal), payload);
    // Simulate an older TEST database: executable files exist but the new tables do not.
    const db = await orm.em.getConnection().getNativeClient();
    db.exec("DROP TABLE resource_file; DROP TABLE resource_package");
    await closeDatabase(orm);
    orm = await openDatabase(data);
    await assert.rejects(pluginFiles(data, orm).read(tuple, new AbortController().signal), { code: "resource-unavailable" });
    assert.deepEqual((await pluginStorage(orm).read("state", "kept"))?.value, { text: "preserve" });
    assert.deepEqual(await notesIn(orm).list(), [{ id, ...note }]);
    assert.equal((await pluginFiles(data, orm).load(digest, tuple.path) as { default: string }).default, "run");
  } finally { await closeDatabase(orm); rmSync(data, { recursive: true, force: true }); }
});

test("plugin files: two removals leave the digest absent", () => withFiles(async (_data, store) => {
  await store.put(contents());
  await Promise.all([store.remove(digest), store.remove(digest)]);
  await assert.rejects(store.read(tuple, new AbortController().signal), { code: "resource-unavailable" });
}));

// A process of its own: the wrapped ports only report that they ran.
const killedProcess = (spec: string) => `
  import { writeSync } from "node:fs";
  import { killing } from ${JSON.stringify(new URL("../src/db/kill.ts", import.meta.url).href)};
  const ran = name => async () => { writeSync(1, name + " "); };
  const { storage, files } = killing({ storage: { save: ran("save") }, files: { put: ran("put") } }, "${spec}");
  for (let n = 0; n < 2; n += 1) { await files.put(); await storage.save(); }
  writeSync(1, "end");
`;

test("kill wrappers: the process dies before or after the n-th put or save", () => {
  const expected = {
    "before:put:1": "", "after:put:1": "put ", "before:save:2": "put save put ", "after:save:2": "put save put save ",
  };
  for (const [spec, output] of Object.entries(expected)) {
    const run = spawnSync(process.execPath, ["--input-type=module", "--eval", killedProcess(spec)], {
      encoding: "utf8", timeout: 10_000, cwd: fileURLToPath(new URL(".", import.meta.url)),
    });
    assert.ok(run.signal === "SIGKILL" || (process.platform === "win32" && run.status === 1), spec + run.stderr);
    assert.equal(run.stdout, output, spec);
  }
});
