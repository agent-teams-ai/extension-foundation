import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { storageChecks } from "@extension-foundation/host/testing";
import { openDatabase } from "../src/db/orm.ts";
import { pluginFiles } from "../src/db/plugin-files.ts";
import { pluginStorage } from "../src/db/plugin-storage.ts";

const temporary = (): string => mkdtempSync(join(tmpdir(), "ef-notes-"));

const checks = storageChecks(async () => {
  const data = temporary();
  const orm = await openDatabase(data);
  return {
    storage: pluginStorage(orm),
    async dispose() {
      await orm.close();
      rmSync(data, { recursive: true, force: true });
    },
  };
});
for (const check of checks) test("SQLite storage: " + check.name, check.run);

const digest = "sha256:" + "a".repeat(64);
const encode = (text: string): Uint8Array => new TextEncoder().encode(text);
const files = new Map([["logic/run.js", encode("export default 'run';\n")]]);

async function withFiles(body: (data: string) => Promise<void>): Promise<void> {
  const data = temporary();
  try {
    await body(data);
  } finally {
    rmSync(data, { recursive: true, force: true });
  }
}

test("plugin files: the same digest twice is loadable as a module", () => withFiles(async data => {
  const store = pluginFiles(data);
  await store.put(digest, files);
  await store.put(digest, files);
  const loaded = await store.load(digest, "logic/run.js") as { readonly default: string };
  assert.equal(loaded.default, "run");
  assert.deepEqual(readdirSync(join(data, "plugins")), ["a".repeat(64)]);
  assert.deepEqual(JSON.parse(readFileSync(join(data, "plugins", "a".repeat(64), "package.json"), "utf8")),
    { type: "module" });
  await store.remove(digest);
  assert.deepEqual(readdirSync(join(data, "plugins")), []);
}));

test("plugin files: nothing is read or written outside the digest directory", () => withFiles(async data => {
  const store = pluginFiles(data);
  for (const path of ["../out.js", "logic/../../out.js", join(data, "out.js"), ""]) {
    await assert.rejects(store.put(digest, new Map([...files, [path, encode("")]])), path);
    await assert.rejects(store.load(digest, path), path);
  }
  for (const bad of ["sha256:..", "..", "sha256:" + "a".repeat(63)]) {
    await assert.rejects(store.put(bad, files), bad);
    await assert.rejects(store.remove(bad), bad);
  }
  assert.deepEqual(readdirSync(data), []);
}));
