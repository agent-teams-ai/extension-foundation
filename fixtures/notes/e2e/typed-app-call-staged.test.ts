import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { constants } from "node:fs";
import { copyFile, readFile, unlink } from "node:fs/promises";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const consumer = process.env["EF_TYPED_NOTES_APP"];
test("the clean installed Notes TEST consumer invokes its installed Hana SDK", { skip: consumer === undefined }, async () => {
  assert.ok(consumer);
  const pkg: unknown = JSON.parse(await readFile(join(consumer, "package.json"), "utf8"));
  assert.ok(typeof pkg === "object" && pkg !== null && "name" in pkg && pkg.name === "typed-notes-test");
  assert.ok("dependencies" in pkg && typeof pkg.dependencies === "object" && pkg.dependencies !== null &&
    "@hana/desk-contract" in pkg.dependencies && typeof pkg.dependencies["@hana/desk-contract"] === "string" &&
    pkg.dependencies["@hana/desk-contract"].startsWith("file:"));
  const entry = join(consumer, "e2e/typed-app-call-staged.test.ts");
  await copyFile(fileURLToPath(new URL("./typed-app-call.integration.ts.template", import.meta.url)), entry, constants.COPYFILE_EXCL);
  try {
    const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => key !== "NODE_TEST_CONTEXT"));
    const run = spawnSync(process.execPath, ["--test", entry], { cwd: consumer, encoding: "utf8", timeout: 60_000, env });
    assert.equal(run.status, 0, `${run.stdout}\n${run.stderr}`);
    assert.match(run.stdout, /Notes calls installed Desk through the typed app path/u);
    assert.match(run.stdout, /(?:#\s*)?pass 1/u);
  } finally { await unlink(entry); }
});
