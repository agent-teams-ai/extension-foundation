import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { packageDigest, readManifest } from "@extension-foundation/core";
import { installNotes } from "./install.ts";

test("copy and desktop fixtures retain distinct archives and verified digests when built together", async () => {
  const installed = await installNotes({ desktop: true, copyFixture: true, migration: true });
  try {
    assert.ok(installed.desktop !== undefined);
    const copy = installed.extra.find(item => item.id === "dave/sender" && item.manifest.version === "3.0.0");
    const desktop = installed.desktop.plugins.find(item => item.id === "dave/sender" && item.manifest.version === "3.0.0");
    assert.ok(copy !== undefined && desktop !== undefined);
    assert.notEqual(copy.archive, desktop.archive);
    for (const item of [copy, desktop]) {
      const manifest = readManifest(execFileSync("tar", ["-xzOf", item.archive, "package/plugin.json"]));
      assert.ok(manifest.ok);
      assert.equal(packageDigest(manifest.manifest, text => createHash("sha256").update(text).digest("hex")), item.digest);
      assert.ok((await readFile(item.archive)).length > 0);
    }
    assert.notEqual(copy.digest, desktop.digest);
    assert.equal(installed.extra.filter(item => item.id === "ivy/counter").length, 2);
  } finally { await installed.dispose(); }
});
