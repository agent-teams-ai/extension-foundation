import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, realpath, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

// Scoped Linux/JSDOM read witness, not the complete C3.3 or I8b matrix.
// Explicit TEST entry: node --test fixtures/notes/e2e/c33-installed.check.ts.
// EF_C33_TEST_APP and EF_C33_INPUT identify the isolated sibling app and inputs;
// EF_C33_GM names the exact 5303c6b7 checkout used to materialize app/gm.
const here = dirname(fileURLToPath(import.meta.url));
const repository = resolve(here, "../../..");
const expected = {
  "bob.plugin.tgz": "d808924ee5c3af8d5a70acdc40317a9da11948aa79cb709eeaed42ee0b14b750",
  "acme.plugin.tgz": "0f86a8a2eb5777dd639269ee424e9701d2a54ff183e14268789fe6e9dbcc8453",
  "history-sdk.tgz": "ca55159b573494597bd591575fcab2369de8758426d149630849da0c9db2c9f2",
  "acme-sdk.tgz": "c8b21def12ffbf462952425e823dbca9775fadc4d1dd65a1de12df9c72197807",
  "notes-sdk.tgz": "00b086f9e67fb6091048d9daa89a3027f623466d30c49e4501551030cea0afff",
  "ef-core.tgz": "a99fbe08eeb56fd74955dd6f4d5a7308173f94b0b7d5ca4f18485128bf9f7114",
  "ef-host.tgz": "22ad1f28bf4445c8f377fd6b8f1153e00e92b0cd959232a210e1691cd3df867b",
  "get-modular-core-0.9.0.tgz": "799771dbb641c2172098819fa95e4fcdfb5d2216bd18d775eb7883e83dc1041a",
  "get-modular-assembly-0.9.0.tgz": "85f2833cd2e21b23ab9211806b7a878e83d9d9ff2d7a422a8d74054e8b6047d4",
  "get-modular-resources-0.3.0.tgz": "e53066c853502148f17f774389916eaeb1020a9300ad62b1410291c46cb2aab0",
  "fixture.json": "80162c7428b5991eefc41158bc17a7571a79c576d1a6c6e32c442b217dbdf3e7",
} as const;
const sha256 = async (path: string) => createHash("sha256").update(await readFile(path)).digest("hex");
const run = async (command: string, args: readonly string[], cwd: string, env = process.env) => new Promise<{ code: number | null; output: string }>((accept, reject) => {
  const child = spawn(command, args, { cwd, env, stdio: ["ignore", "pipe", "pipe"] });
  let output = "";
  child.stdout.setEncoding("utf8"); child.stderr.setEncoding("utf8");
  child.stdout.on("data", (text: string) => { output += text; });
  child.stderr.on("data", (text: string) => { output += text; });
  child.once("error", reject);
  child.once("close", (code) => accept({ code, output }));
});

test("clean installed Bob retains a revoked project read without closing its view", async () => {
  const appInput = process.env["EF_C33_TEST_APP"], archivesInput = process.env["EF_C33_INPUT"], gmInput = process.env["EF_C33_GM"];
  assert.ok(appInput && archivesInput && gmInput, "set EF_C33_TEST_APP, EF_C33_INPUT and EF_C33_GM to the prepared TEST cohort");
  const app = await realpath(appInput), archives = await realpath(archivesInput), gm = await realpath(gmInput);
  assert.equal(await realpath(resolve(app, "../input")), archives, "file: lock references the sibling input directory");
  for (const [name, hash] of Object.entries(expected)) assert.equal(await sha256(join(archives, name)), hash, name);
  const files = [
    ["package.json", "c33-package.json"], ["pnpm-workspace.yaml", "c33-workspace.yaml"],
    ["pnpm-lock.yaml", "c33-pnpm-lock.yaml"], ["installed.test.ts", "c33-installed.integration.ts.template"],
  ] as const;
  for (const [actual, reference] of files) assert.deepEqual(await readFile(join(app, actual)), await readFile(join(here, reference)), actual);
  assert.deepEqual(await readFile(join(app, "patches/@mikro-orm__core@7.2.14.patch")),
    await readFile(join(repository, "patches/@mikro-orm__core@7.2.14.patch")));
  const packages = [
    ["@extension-foundation/core", "ef-core.tgz"], ["@extension-foundation/host", "ef-host.tgz"],
    ["@get-modular/assembly", "get-modular-assembly-0.9.0.tgz"], ["@get-modular/core", "get-modular-core-0.9.0.tgz"],
    ["@get-modular/resources", "get-modular-resources-0.3.0.tgz"], ["@test/projects-history-contract", "history-sdk.tgz"],
    ["@acme/projects-contract", "acme-sdk.tgz"], ["@notes/app-contract", "notes-sdk.tgz"],
  ] as const;
  for (const [name, archive] of packages) {
    const installed = await realpath(join(app, "node_modules", name));
    assert.ok(installed.startsWith(join(app, "node_modules/.pnpm") + "/"), `${name} must be a clean installed archive`);
    const temporary = await mkdtemp(join(tmpdir(), "ef-c33-archive-"));
    try {
      const unpack = await run("tar", ["-xzf", join(archives, archive), "-C", temporary], app);
      assert.equal(unpack.code, 0, unpack.output);
      // pnpm adds local dependency bins inside node_modules; the actual archive files must match.
      const same = await run("diff", ["-qr", "--exclude=node_modules", join(temporary, "package"), installed], app);
      assert.equal(same.code, 0, `${name} installed bytes differ: ${same.output}`);
    } finally { await rm(temporary, { recursive: true, force: true }); }
  }
  const head = await run("git", ["rev-parse", "HEAD"], gm);
  assert.equal(head.code, 0); assert.equal(head.output.trim(), "5303c6b73c4807de64451d2e27e0809cf8340121");
  const tree = await run("git", ["rev-parse", "HEAD:tests/qualification/consumer-fixtures/projects-history/src", "HEAD:packages/assembly"], gm);
  assert.equal(tree.code, 0);
  assert.equal(tree.output.trim(), "c5f1c8f6e2eddc50ab52dd525b33b5433dce6562\naa669ce1cc5b8356ea78ca1c13f697dd15f93a08");
  const gmSources = await run("git", ["diff", "--no-index", "--quiet", join(gm, "tests/qualification/consumer-fixtures/projects-history/src"), join(app, "gm")], app);
  assert.equal(gmSources.code, 0, "staged GM source must match the pinned checkout");
  const notesSources = await run("git", ["diff", "--no-index", "--quiet", join(repository, "fixtures/notes/src"), join(app, "src")], app);
  assert.equal(notesSources.code, 0, "staged synthetic Notes source must match this checkout");
  const environment = Object.fromEntries(Object.entries(process.env).filter(([key]) => key !== "NODE_TEST_CONTEXT"));
  const result = await run(process.execPath, ["--test", join(app, "installed.test.ts")], app, { ...environment, EF_C33_INPUT: archives });
  assert.equal(result.code, 0, result.output);
  assert.match(result.output, /installed-view-scoped-revoke-ok/u);
  assert.match(result.output, /pass 1/u);
});
