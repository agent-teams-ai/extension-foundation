import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { openHost, oneOwner } from "@extension-foundation/host";
import { openApplication, requireComplete } from "../src/application.ts";
import { applicationCapabilities } from "../src/app.ts";
import { applicationCloser } from "../src/close-application.ts";
import { local } from "../src/commands.ts";
import { pluginHistory } from "../src/db/history.ts";
import { notesIn } from "../src/db/notes.ts";
import { closeDatabase, openDatabase } from "../src/db/orm.ts";
import { pluginFiles } from "../src/db/plugin-files.ts";
import { pluginStorage } from "../src/db/plugin-storage.ts";
import { secretStore } from "../src/db/secrets.ts";

const withData = async (run: (directory: string) => Promise<void>) => {
  const directory = await mkdtemp(join(tmpdir(), "notes-startup-unwind-"));
  try { await run(directory); } finally { await rm(directory, { recursive: true, force: true }); }
};
const reopen = async (directory: string) => { const orm = await openDatabase(directory); await closeDatabase(orm); };

test("a real pre-Host secrets failure releases SQLite", () => withData(async directory => {
  await mkdir(join(directory, "secrets.key"));
  await assert.rejects(openApplication(directory));
  await reopen(directory);
}));

test("failure after Host startup preserves its cause and releases SQLite after cleanup", () => withData(async directory => {
  const original = new Error("injected synthetic borrow refusal");
  await assert.rejects(openApplication(directory, { borrow: () => { throw original; } }), error => error === original);
  await reopen(directory);
}));

test("the actual Notes caller unwinds a failure after its Host and area start", () => withData(async directory => {
  const child = spawn(process.execPath, [new URL("../src/main.ts", import.meta.url).pathname, directory], {
    env: { ...process.env, NOTES_FAULT: "startup-after-area" }, stdio: ["pipe", "pipe", "pipe"],
  });
  let stderr = "";
  child.stderr.setEncoding("utf8"); child.stderr.on("data", chunk => { stderr += chunk; });
  child.stdin.end();
  const [code] = await once(child, "exit");
  assert.notEqual(code, 0);
  assert.match(stderr, /notes-test-startup-after-area/u);
  await reopen(directory);
}));

test("real Host cleanup retains the SQLite guard until admitted physical work settles", { timeout: 15000 }, async t => withData(async directory => {
  const orm = await openDatabase(directory);
  const entered = Promise.withResolvers<void>(), release = Promise.withResolvers<void>(), finished = Promise.withResolvers<void>();
  t.signal.addEventListener("abort", () => { release.resolve(); }, { once: true });
  const host = await openHost({
    storage: pluginStorage(orm), files: pluginFiles(directory, orm), history: pluginHistory(orm),
    secrets: secretStore(orm, directory), rights: oneOwner(local.id),
    capabilities: applicationCapabilities(notesIn(orm), undefined, async () => {
      entered.resolve();
      try { await release.promise; return null; } finally { finished.resolve(); }
    }),
  });
  const close = applicationCloser({
    before: async () => ({ complete: true, settled: true, debts: [] }), host: host.close, database: () => closeDatabase(orm),
  });
  try {
    const area = await host.area("notes");
    const calling = area.call("host/notify", { to: "me", title: "held" }, local);
    void calling.catch(() => {});
    await Promise.race([entered.promise, calling.then(() => { throw new Error("capability finished before hold"); }, error => { throw error; })]);
    const first = await close();
    assert.equal(first.complete, false); assert.equal(first.settled, false);
    await assert.rejects(openDatabase(directory), /database is locked/u);
    release.resolve(); await finished.promise; await Promise.allSettled([calling]);
    const final = await close();
    assert.equal(final.complete, true); assert.equal(final.settled, true);
    await reopen(directory);
  } finally { release.resolve(); await close(); }
}));


test("a settled cleanup with debt retains the real SQLite guard", () => withData(async directory => {
  const orm = await openDatabase(directory);
  let complete = false;
  const close = applicationCloser({
    before: async () => ({ complete: true, settled: true, debts: [] }),
    host: async () => requireComplete({ complete, settled: true, debts: complete ? [] : [{ kind: "test-debt" }] }),
    database: () => closeDatabase(orm),
  });
  try {
    const pending = await close();
    assert.equal(pending.complete, false); assert.equal(pending.settled, false);
    await assert.rejects(openDatabase(directory), /database is locked/u);
    complete = true;
    const done = await close();
    assert.equal(done.complete, true); assert.equal(done.settled, true);
    await reopen(directory);
  } finally { complete = true; await close(); }
}));
