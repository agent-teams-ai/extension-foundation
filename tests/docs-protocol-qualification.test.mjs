import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { lstat, readFile } from "node:fs/promises";
import test from "node:test";

test("ordinary Docs caller retains the inputless required gate and retires active managed paths", async () => {
  const caller = await readFile(
    new URL("../.github/workflows/docs-protocol.yml", import.meta.url),
    "utf8",
  );
  const revision = caller.match(/docs-protocol-authoring\.yml@([a-f0-9]{40})\n$/u)?.[1];
  assert.ok(
    revision && revision !== "0".repeat(40),
    "The caller must pin an immutable ordinary source.",
  );
  assert.equal(
    caller,
    `name: Documentation Protocol\n\non:\n  pull_request:\n  merge_group:\n  push:\n\npermissions:\n  contents: read\n  id-token: write\n\njobs:\n  docs-protocol:\n    uses: agent-teams-ai/.github/.github/workflows/docs-protocol-authoring.yml@${revision}\n`,
  );
  for (const path of ["docs-consumer-integration.json", "docs-protocol-managed-state.json"]) {
    await assert.rejects(
      lstat(new URL(`../architecture/foundation/${path}`, import.meta.url)),
      { code: "ENOENT" },
    );
  }
});

test("historical stable31 integration retains its data-only qualification scenarios", async () => {
  const [integrationBytes, managedStateBytes, qualification, activeProfile] = await Promise.all([
    readFile(
      new URL("./fixtures/docs-managed-stable31/docs-consumer-integration.json", import.meta.url),
      "utf8",
    ),
    readFile(
      new URL("./fixtures/docs-managed-stable31/docs-protocol-managed-state.json", import.meta.url),
      "utf8",
    ),
    readFile(
      new URL("../architecture/foundation/docs-protocol-qualification.json", import.meta.url),
      "utf8",
    ).then(JSON.parse),
    readFile(
      new URL("../architecture/foundation/document-authoring.yaml", import.meta.url),
      "utf8",
    ),
  ]);
  for (const [bytes, expected] of [
    [integrationBytes, "a7a8be4ac9b7af4e292718ef564a9ffa7eac2ccbe3fbb317b618180d04d824bd"],
    [managedStateBytes, "e4158564848f7c8f67e2f9fbfddcd6130f011cb8482104d5e05b6e073d104933"],
  ]) {
    assert.equal(createHash("sha256").update(bytes).digest("hex"), expected);
  }
  const integration = JSON.parse(integrationBytes);
  assert.equal(integration.schemaVersion, 3);
  assert.equal(integration.cohort.schemaVersion, 2);
  assert.equal(integration.cohort.cohortId, "docs-2026-10-03-stable31");
  assert.equal(integration.cohort.schemas.managedState, 2);
  assert.equal(integration.cohort.workflow.revision, "b30455e32cf5d54ade6d8301637701347e4ce57c");
  assert.deepEqual(integration.qualification, {
    contractPath: "architecture/foundation/docs-protocol-qualification.json",
    gateCommand: "pnpm docs:protocol:check",
  });
  assert.equal(qualification.schemaVersion, 2);
  assert.deepEqual(Object.keys(qualification).sort(), ["scenarios", "schemaVersion"]);
  assert.deepEqual(qualification.scenarios.map(({ type }) => type).sort(), [
    "adr",
    "architecture",
    "open-decision",
    "research",
  ]);
  assert.deepEqual(
    [...activeProfile.matchAll(/^    - type: ([a-z-]+)$/gmu)].map(([, type]) => type).sort(),
    qualification.scenarios.map(({ type }) => type).sort(),
  );
  assert.equal(
    new Set(qualification.scenarios.map(({ id }) => id)).size,
    qualification.scenarios.length,
  );
  for (const { expected, intent } of qualification.scenarios) {
    assert.deepEqual(
      Object.keys(intent)
        .filter((key) => ["id", "owner", "summary", "title"].includes(key))
        .sort(),
      ["id", "owner", "summary", "title"],
    );
    assert.equal(expected.metadataStorage, "frontmatter");
    assert.equal(expected.reachability.state, "manual-required");
    assert.ok(expected.documentPath.endsWith(".md"));
  }
});
