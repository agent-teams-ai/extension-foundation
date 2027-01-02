import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { pathToFileURL } from "node:url";
import { isEntryPoint } from "../src/entry-point.ts";

test("the Notes entry guard runs through a symlinked script directory", async () => {
  const base = await mkdtemp(join(tmpdir(), "notes-entry-"));
  try {
    const real = join(base, "real");
    await mkdir(real);
    const script = join(real, "main.ts");
    await writeFile(script, "");
    const linked = join(base, "linked");
    await symlink(real, linked, "dir");
    assert.equal(isEntryPoint(script, pathToFileURL(script).href), true);
    assert.equal(isEntryPoint(join(linked, "main.ts"), pathToFileURL(script).href), true);
    assert.equal(isEntryPoint(script, pathToFileURL(join(real, "other.ts")).href), false);
    assert.equal(isEntryPoint(join(base, "missing.ts"), pathToFileURL(script).href), false);
    assert.equal(isEntryPoint(undefined, pathToFileURL(script).href), false);
  } finally {
    await rm(base, { recursive: true, force: true });
  }
});
