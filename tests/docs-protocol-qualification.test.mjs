import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("managed integration owns a closed generation qualification contract and external gate", async () => {
  const [integration, qualification, activeProfile, callerWorkflow] = await Promise.all([
    readFile(
      new URL("../architecture/foundation/docs-consumer-integration.json", import.meta.url),
      "utf8",
    ).then(JSON.parse),
    readFile(
      new URL("../architecture/foundation/docs-protocol-qualification.json", import.meta.url),
      "utf8",
    ).then(JSON.parse),
    readFile(
      new URL("../architecture/foundation/document-authoring.yaml", import.meta.url),
      "utf8",
    ),
    readFile(new URL("../.github/workflows/docs-protocol.yml", import.meta.url), "utf8"),
  ]);
  assert.ok(
    integration.schemaVersion === 3 || integration.schemaVersion === 4,
    "Only the declared generation 2 and generation 3 integration contracts are admitted.",
  );
  const generation3 = integration.schemaVersion === 4;
  assert.equal(integration.cohort.schemaVersion, generation3 ? 3 : 2);
  assert.deepEqual(
    integration.cohort.schemas,
    generation3
      ? {
          consumerIntegration: 4,
          managedState: 3,
          docsProtocol: 1,
          qualificationReceipt: 1,
        }
      : { consumerIntegration: 3, managedState: 2, docsProtocol: 1 },
  );
  if (generation3) {
    // The actual qualified cohort supplies coordinates; no future tuple is invented here.
    assert.match(integration.cohort.candidateDigest, /^sha256:(?!0{64}$)[a-f0-9]{64}$/u);
    assert.match(integration.cohort.workflow.revision, /^(?!0{40}$)[a-f0-9]{40}$/u);
  } else {
    assert.equal(integration.cohort.cohortId, "docs-2026-10-03-stable31");
    assert.equal(integration.cohort.workflow.revision, "b30455e32cf5d54ade6d8301637701347e4ce57c");
  }
  assert.equal(integration.cohort.workflow.repository, "agent-teams-ai/.github");
  assert.equal(integration.cohort.workflow.path, ".github/workflows/docs-protocol-check.yml");
  assert.deepEqual(
    [...callerWorkflow.matchAll(/^\s+uses: (.+)$/gmu)].map(([, value]) => value),
    [
      `agent-teams-ai/.github/.github/workflows/docs-protocol-check.yml@${integration.cohort.workflow.revision}`,
    ],
  );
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
