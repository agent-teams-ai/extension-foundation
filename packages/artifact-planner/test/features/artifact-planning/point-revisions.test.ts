import { deepEqual, equal, ok } from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { artifactPlannerPolicy, createArtifactPlanner, readReleaseManifest, type PlannerInput } from "../../../src/features/artifact-planning/index.ts";

const oldDigest = `sha256:${"2".repeat(64)}`;
const newDigest = `sha256:${"3".repeat(64)}`;
const oldManifest = '{"publisher":"qualification","id":"review/old","version":"1.0.0","target":"node","requires":[],"host":[],"peers":[],"optional":[],"provides":[],"pointOffers":[],"pointRequirements":[{"contributionId":"check","owner":{"kind":"host"},"dataContract":"review","dataRevision":1,"optional":false,"point":"document/review","revision":1,"operation":"add"}],"permissions":[]}';
const newManifest = '{"publisher":"qualification","id":"review/new","version":"1.0.0","target":"node","requires":[],"host":[],"peers":[],"optional":[],"provides":[],"pointOffers":[],"pointRequirements":[{"contributionId":"check","owner":{"kind":"host"},"dataContract":"review","dataRevision":1,"optional":false,"point":"document/review","revision":2,"operation":"replace"}],"permissions":[]}';
const points: PlannerInput["points"] = [
  { id: "document/review", revision: 2, dataContract: "review", dataRevision: 1, operations: ["replace"] },
  { id: "document/review", revision: 1, dataContract: "review", dataRevision: 1, operations: ["add"] },
];

function input(): PlannerInput {
  return {
    policy: artifactPlannerPolicy, snapshot: "test/mixed-point-revisions", window: "explicit-listed-releases", complete: true,
    plugins: ["review/old", "review/new"],
    releases: [readReleaseManifest(oldManifest, oldDigest), readReleaseManifest(newManifest, newDigest)],
    manifests: Object.fromEntries([[oldDigest, oldManifest], [newDigest, newManifest]]), scope: "test/host", target: "node",
    expectedRevision: "host/1", hostRevision: "host/1",
    roots: [{ id: "review/old", range: "1.0.0" }, { id: "review/new", range: "1.0.0" }],
    bundles: [], capabilities: [], peerBindings: {}, points, denied: [],
    changes: { add: ["review/old", "review/new"], replace: [], remove: [] },
    limits: { bytes: 65_536, candidates: 2, packages: 2, edges: 2, depth: 2, turns: 100, diagnostics: 16 },
  };
}

async function planner() {
  return createArtifactPlanner(Uint8Array.from(await readFile(new URL("../../../dist/solver.wasm", import.meta.url))));
}

test("real WASM plans independently declared point revisions without changing either exact binding", async () => {
  const runtime = await planner();
  const request = input();
  const result = runtime.plan(request);
  ok(result.status === "planned");
  deepEqual(result.entries, [
    { publisher: "qualification", id: "review/new", version: "1.0.0", target: "node", digest: newDigest },
    { publisher: "qualification", id: "review/old", version: "1.0.0", target: "node", digest: oldDigest },
  ]);
  deepEqual(result.delta, [{ id: "review/new", action: "add" }, { id: "review/old", action: "add" }]);
  const reversed = runtime.plan({ ...request, points: [...points].reverse(), roots: [...request.roots].reverse(),
    plugins: [...request.plugins].reverse(), releases: [...request.releases].reverse() });
  ok(reversed.status === "planned");
  equal(reversed.canonical, result.canonical);
  deepEqual(reversed.entries, result.entries);
});

test("a listed operation at another point revision cannot make the required release eligible", async () => {
  const runtime = await planner();
  for (const offered of [
    [{ id: "document/review", revision: 1, dataContract: "review", dataRevision: 1, operations: ["replace"] },
      { id: "document/review", revision: 2, dataContract: "review", dataRevision: 1, operations: ["add"] }],
    [{ id: "document/review", revision: 3, dataContract: "review", dataRevision: 1, operations: ["add", "replace"] }],
  ] as const) {
    const result = runtime.plan({ ...input(), points: offered });
    ok(result.status === "refused");
    equal(result.reason, "unsatisfiable");
    ok(result.details.includes("review/old@1.0.0:unsupported-extension:document/review"));
    ok(result.details.includes("review/new@1.0.0:unsupported-extension:document/review"));
    equal("entries" in result, false);
  }
});

test("duplicate exact point identities refuse even when their operations differ", async () => {
  const runtime = await planner();
  for (const operations of [["add"], ["replace"]] as const) {
    deepEqual(runtime.plan({ ...input(), points: [...points, { id: "document/review", revision: 1, dataContract: "review", dataRevision: 1, operations }] }),
      { status: "refused", reason: "ambiguous-provider", details: ["extension point"], turns: 0 });
  }
});

test("Host point revisions must be positive safe integers", async () => {
  const runtime = await planner();
  for (const revision of [0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1, Number.NaN, Number.POSITIVE_INFINITY]) {
    deepEqual(runtime.plan({ ...input(), points: [{ id: "document/review", revision, dataContract: "review", dataRevision: 1, operations: ["add"] }] }),
      { status: "refused", reason: "invalid-point-revision", details: ["document/review"], turns: 0 });
  }
});
