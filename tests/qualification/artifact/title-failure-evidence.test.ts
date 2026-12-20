import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { retainTitleFailureEvidence } from "./title-failure-evidence.ts";

test("failed title campaign retains only bounded cleanup identities, never publisher secrets or capabilities", async () => {
  const root = await mkdtemp(join(tmpdir(), "ef-title-failure-evidence-TEST-"));
  const artifacts = await mkdtemp(join(tmpdir(), "ef-title-failure-export-TEST-"));
  try {
    const id = "12345678-1234-1234-1234-123456789abc";
    const pending = join(root, "isolated-title-journal/pending");
    await mkdir(pending, {recursive: true});
    await mkdir(join(root, "publisher"));
    await writeFile(join(root, "publisher/private-key.pem"), "SECRET_PUBLISHER_KEY");
    await writeFile(join(root, "isolated-title-inputs.json"), JSON.stringify({nonce: "SECRET_CAPABILITY_NONCE"}));
    await writeFile(join(pending, id + ".json"), JSON.stringify({schemaVersion: 1, operationId: id, operation: "execute",
      containerName: `ef-title-run-test-${id}`, imageId: `sha256:${"a".repeat(64)}`, scratchDirectory: join(root, `native/title-${id}`), nonce: "SECRET_EXTRA_KEY"}));
    await symlink(join(root, "publisher/private-key.pem"), join(pending, "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa.json"));
    await writeFile(join(pending, "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb.json"), JSON.stringify({nonce: "SECRET_MALFORMED"}));
    const output = await readFile(await retainTitleFailureEvidence(root, artifacts), "utf8");
    assert.ok(!output.includes("SECRET") && !output.includes("nonce") && !output.includes("private-key"));
    const retained = JSON.parse(output) as {observations: {records: {operationId: string}[]; refused: number}[]};
    assert.equal(retained.observations.length, 1);
    assert.equal(retained.observations[0]?.refused, 2);
    assert.deepEqual(retained.observations[0]?.records.map(value => value.operationId), [id]);
  } finally { await rm(root, {recursive: true, force: true}); await rm(artifacts, {recursive: true, force: true}); }
});
