import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { storageChecks } from "@extension-foundation/host/testing";
import { closeDatabase, openDatabase } from "../src/db/orm.ts";
import { pluginFiles } from "../src/db/plugin-files.ts";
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
  const refused = /not a file of the plugin/u;
  // A real module next to the digest directories: only the path check keeps it out.
  const outside = join(data, "plugins", "out.js");
  mkdirSync(join(data, "plugins"));
  writeFileSync(outside, "export default 'out';\n");
  for (const path of ["../out.js", "logic/../../out.js", outside, ""]) {
    await assert.rejects(store.put(digest, new Map([...files, [path, encode("")]])), refused, path);
    await assert.rejects(store.load(digest, path), refused, path);
  }
  for (const bad of ["sha256:..", "..", "sha256:" + "a".repeat(63)]) {
    await assert.rejects(store.put(bad, files), /not a digest/u, bad);
    await assert.rejects(store.remove(bad), /not a digest/u, bad);
  }
  assert.deepEqual(readdirSync(join(data, "plugins")), ["out.js"]);
  assert.equal(readFileSync(outside, "utf8"), "export default 'out';\n");
}));

test("plugin files: two removals of one digest at once both succeed", () => withFiles(async data => {
  const store = pluginFiles(data);
  await store.put(digest, files);
  await Promise.all([store.remove(digest), store.remove(digest)]);
  assert.deepEqual(readdirSync(join(data, "plugins")), []);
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
