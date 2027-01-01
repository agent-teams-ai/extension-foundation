import assert from "node:assert/strict";
import test from "node:test";
import { createHash } from "node:crypto";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { materializeBuiltIns } from "./built-ins.ts";
import type { BuiltPlugin } from "./build-plugins.ts";
import { manifestFor } from "./package-reader-fixtures.ts";

test("the built-in record pins captured source and archive digest, and refuses source changed after packing", async () => {
  const root = await mkdtemp(join(tmpdir(), "notes-built-in-"));
  const source = join(root, "source");
  const app = join(root, "app");
  await mkdir(source); await mkdir(join(app, "desktop"), { recursive: true });
  const text = "export default { id: 'hana/desk' };\n";
  await writeFile(join(source, "plugin.ts"), text);
  const plugin: BuiltPlugin = { id: "hana/desk", source, digest: "sha256:verified-archive", archive: join(root, "plugin.tgz"),
    manifest: manifestFor({}, { id: "hana/desk", title: "Desk" }),
    sourceFiles: [{ path: "plugin.ts", digest: createHash("sha256").update(text).digest("hex") }],
  };
  try {
    await materializeBuiltIns(app, [plugin]);
    const record = await readFile(join(app, "desktop/built-ins.ts"), "utf8");
    assert.equal(record.includes('digest: "sha256:verified-archive"'), true);
    assert.equal(record.includes('version: "1.0.0"'), true);
    assert.equal(await readFile(join(app, "built-ins/hana-desk/plugin.ts"), "utf8"), text);
    await writeFile(join(source, "plugin.ts"), text + "throw new Error('changed');");
    await assert.rejects(materializeBuiltIns(app, [plugin]), /built-in-source-changed/u);
  } finally { await rm(root, { recursive: true, force: true }); }
});
