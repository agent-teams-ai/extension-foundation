import { deepEqual, equal, throws, rejects } from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { createArtifactPlanner, artifactPlannerPolicy, readReleaseManifest, type PlannerInput } from "../../../src/features/artifact-planning/index.ts";

const encoded = JSON.stringify({ publisher: "qualification", id: "example/feature", version: "1.0.0", target: "node",
  requires: [], host: [], peers: [], optional: [], provides: [], pointOffers: [], pointRequirements: [], permissions: ["requested/read"] });
const digest = `sha256:${"1".repeat(64)}`;

test("captured release data has a closed bounded schema and a separate digest", () => {
  deepEqual(readReleaseManifest(encoded, digest), {
    publisher: "qualification", id: "example/feature", version: "1.0.0", target: "node", digest,
    requires: [], host: [], peers: [], optional: [], provides: [], pointOffers: [], pointRequirements: [], permissions: ["requested/read"],
  });
  equal(Object.isFrozen(readReleaseManifest(encoded, digest)), true);
  equal(Object.isFrozen(readReleaseManifest(encoded, digest).requires), true);
  throws(() => readReleaseManifest(encoded.replace('"publisher":', '"digest":"self-asserted","publisher":'), digest),
    /invalid-release-manifest/u);
  throws(() => readReleaseManifest(encoded.replace('"pointOffers":[],"pointRequirements":[]', '"extensions":[]'), digest), /invalid-release-manifest/u);
  throws(() => readReleaseManifest(encoded, "tag:latest"), /invalid-release-manifest/u);
  throws(() => readReleaseManifest(" ".repeat(65_537) + encoded, digest), /budget-exhausted/u);
});

test("real bundled WASM creates a frozen exact lock and rejects unknown policy", async () => {
  const bytes = Uint8Array.from(await readFile(new URL("../../../dist/solver.wasm", import.meta.url)));
  const planner = await createArtifactPlanner(bytes);
  equal(Object.isFrozen(planner), true);
  const release = readReleaseManifest(encoded, digest);
  const input: PlannerInput = { policy: artifactPlannerPolicy, snapshot: "test/snapshot-1", window: "explicit-release",
    complete: true, plugins: [release.id], releases: [release], manifests: Object.fromEntries([[digest, encoded]]), scope: "test/host",
    target: "node", expectedRevision: "1", hostRevision: "1", roots: [{ id: release.id, range: "1.0.0" }],
    bundles: [], capabilities: [], peerBindings: {}, points: [], denied: [], changes: { add: [release.id], remove: [], replace: [] },
    limits: { bytes: 65_536, candidates: 1, packages: 1, edges: 1, depth: 2, turns: 100, diagnostics: 10 } };
  const result = planner.plan(input);
  equal(result.status, "planned");
  if (result.status !== "planned") throw new Error("expected-planned-result");
  deepEqual(result.entries, [{ publisher: release.publisher, id: release.id, version: release.version, target: release.target, digest }]);
  equal(Object.isFrozen(result.entries.at(0)), true);
  equal(result.canonical.includes("requested/read"), false);
  deepEqual(planner.plan({ ...input, policy: "unknown/v1" }), {
    status: "refused", reason: "unsupported-policy", details: ["input"], turns: 0,
  });
  deepEqual(planner.plan({ ...input, prior: { policy: "unknown/v1", target: "node", scope: "test/host", entries: [], pointBindings: [] } }), {
    status: "refused", reason: "unsupported-policy", details: ["prior"], turns: 0,
  });
  await rejects(createArtifactPlanner(new Uint8Array([0])), WebAssembly.CompileError);
});

test("release offers and requirements use the canonical Core operation vocabulary", () => {
  const base = { publisher: "qualification", id: "example/feature", version: "1.0.0", target: "node", requires: [], host: [], peers: [], optional: [], provides: [], permissions: [] };
  const offer = { point: "checks", revision: 1, operations: ["add"], dataContract: "check", dataRevision: 1 };
  const requirement = { contributionId: "check", owner: { kind: "host" }, point: "checks", revision: 1, operation: "add", dataContract: "check", dataRevision: 1, optional: false };
  for (const operation of ["add", "observe", "decorate", "replace"]) {
    equal(readReleaseManifest(JSON.stringify({ ...base, pointOffers: [{ ...offer, operations: [operation] }], pointRequirements: [{ ...requirement, operation }] }), digest).pointRequirements.at(0)?.operation, operation);
  }
  for (const operation of ["execute", "ADD", "", null, 1]) {
    throws(() => readReleaseManifest(JSON.stringify({ ...base, pointOffers: [{ ...offer, operations: [operation] }], pointRequirements: [] }), digest), /invalid-release-manifest/u);
    throws(() => readReleaseManifest(JSON.stringify({ ...base, pointOffers: [], pointRequirements: [{ ...requirement, operation }] }), digest), /invalid-release-manifest/u);
  }
});
