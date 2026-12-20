import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { retainTitleFailureEvidence } from "./title-failure-evidence.ts";

const id = "12345678-1234-1234-1234-123456789abc";
function record(root: string, operationId = id, scratch = `title-${operationId}`) {
  return {schemaVersion: 1, operationId, operation: "execute", containerName: `ef-title-run-test-${operationId}`,
    imageId: `sha256:${"a".repeat(64)}`, scratchDirectory: join(root, "native", scratch), nonce: "SECRET_EXTRA_KEY"};
}
async function fixture(body: (root: string, artifacts: string, pending: string) => Promise<void>) {
  const root = await mkdtemp(join(tmpdir(), "ef-title-failure-evidence-TEST-"));
  const artifacts = await mkdtemp(join(tmpdir(), "ef-title-failure-export-TEST-"));
  try {
    const pending = join(root, "isolated-title-journal/pending");
    await mkdir(pending, {recursive: true});
    await body(root, artifacts, pending);
  } finally { await rm(root, {recursive: true, force: true}); await rm(artifacts, {recursive: true, force: true}); }
}
async function retained(root: string, artifacts: string) {
  const output = await readFile(await retainTitleFailureEvidence(root, artifacts), "utf8");
  assert.ok(!output.includes("SECRET") && !output.includes("nonce") && !output.includes("private-key"));
  return JSON.parse(output) as {observations: {count: number; omitted: number; records: {operationId: string}[]; refused: number}[]};
}

test("failed title campaign retains only exact bounded cleanup identities, never publisher secrets or capabilities", async () => {
  await fixture(async (root, artifacts, pending) => {
    await mkdir(join(root, "publisher"));
    await writeFile(join(root, "publisher/private-key.pem"), "SECRET_PUBLISHER_KEY");
    await writeFile(join(root, "isolated-title-inputs.json"), JSON.stringify({nonce: "SECRET_CAPABILITY_NONCE"}));
    await writeFile(join(pending, id + ".json"), JSON.stringify(record(root)));
    const wrong = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
    await writeFile(join(pending, wrong + ".json"), JSON.stringify(record(root, wrong, `not-title-${wrong}`)));
    await writeFile(join(pending, "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb.json"), JSON.stringify({nonce: "SECRET_MALFORMED"}));
    await writeFile(join(pending, "cccccccc-cccc-cccc-cccc-cccccccccccc.json"), " ".repeat(4097));
    const report = await retained(root, artifacts);
    assert.equal(report.observations.length, 1);
    assert.equal(report.observations[0]?.refused, 3);
    assert.deepEqual(report.observations[0]?.records.map(value => value.operationId), [id]);
  });
});

test("failure evidence refuses file symlinks without opening their contents", {skip: process.platform === "win32"}, async () => {
  await fixture(async (root, artifacts, pending) => {
    await writeFile(join(root, "private-key.pem"), "SECRET_PUBLISHER_KEY");
    await symlink(join(root, "private-key.pem"), join(pending, id + ".json"));
    const report = await retained(root, artifacts);
    assert.equal(report.observations[0]?.refused, 1);
    assert.deepEqual(report.observations[0]?.records, []);
  });
});

test("failure evidence visits at most128 entries and reports the exact omitted and refused counts", async () => {
  await fixture(async (root, artifacts, pending) => {
    const ids = Array.from({length: 130}, (_, index) => `${index.toString(16).padStart(8, "0")}-1234-1234-1234-123456789abc`);
    for (const [index, operationId] of ids.entries()) {
      await writeFile(join(pending, operationId + ".json"), JSON.stringify(index === 0 ? {nonce: "SECRET_MALFORMED"} : record(root, operationId)));
    }
    const report = await retained(root, artifacts);
    assert.equal(report.observations[0]?.count, 130);
    assert.equal(report.observations[0]?.omitted, 2);
    assert.equal(report.observations[0]?.refused, 1);
    assert.deepEqual(report.observations[0]?.records.map(value => value.operationId), ids.slice(1, 128));
  });
});
