import { equal, ok, deepEqual } from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { artifactPlannerPolicy, createArtifactPlanner, readReleaseManifest, type PlannerInput, type Release, type PointRequirement } from "../../../src/index.ts";
import { plan } from "../../../src/features/artifact-planning/planner.ts";
const offer = { point: "checks", revision: 1, operations: ["add"], dataContract: "check", dataRevision: 1 };
const requirement: PointRequirement = { owner: { kind: "plugin", publisher: "review-team", id: "review" }, point: "checks", revision: 1,
  operation: "add", dataContract: "check", dataRevision: 1, optional: false };
function release(id: string, version: string, extra: Partial<Release> = {}): Release {
  return { publisher: "review-team", id, version, target: "node", digest: "", requires: [], host: [], peers: [], optional: [], provides: [],
    pointOffers: [], pointRequirements: [], permissions: [], ...extra };
}
function input(values: readonly Release[]): PlannerInput {
  const manifests: Record<string, string> = {};
  const releases = values.map((value, index) => {
    const { digest: _, ...manifest } = value;
    const digest = `sha256:${String(index + 1).repeat(64)}`;
    const encoded = JSON.stringify(manifest); manifests[digest] = encoded;
    return readReleaseManifest(encoded, digest);
  });
  return { policy: artifactPlannerPolicy, snapshot: "test", window: "finite", complete: true, plugins: [...new Set(values.map(value => value.id))],
    releases, manifests, scope: "test", target: "node", expectedRevision: "1", hostRevision: "1", roots: [{ id: "consumer", range: "*" }],
    bundles: [], capabilities: [], peerBindings: {}, points: [], denied: [], changes: { add: ["consumer", "review"], remove: [], replace: [] },
    limits: { bytes: 65536, candidates: 10, packages: 10, edges: 20, depth: 10, turns: 100, diagnostics: 32 } };
}
const runtime = await createArtifactPlanner(Uint8Array.from(await readFile(new URL("../../../dist/solver.wasm", import.meta.url))));
const consumer = release("consumer", "1.0.0", { pointRequirements: [requirement] });
const old = release("review", "1.0.0", { pointOffers: [offer] });
const newer = release("review", "2.0.0", { pointOffers: [{ ...offer, revision: 2 }] });
test("selected owner must offer the exact tuple; transitive selection uses one release", () => {
  const request = input([consumer, old, newer]);
  const selected = runtime.plan(request); ok(selected.status === "planned");
  equal(selected.entries.find(value => value.id === "review")?.version, "1.0.0");
  equal(selected.pointBindings[0]?.provider?.version, "1.0.0");
  const pinned = runtime.plan({ ...request, roots: [...request.roots, { id: "review", range: "2.0.0" }],
    points: [{ id: "checks", ...offer }] });
  equal(pinned.status, "refused");
  equal(Object.isFrozen(selected.pointBindings[0]?.requirement.owner), true);
  const mismatch = runtime.plan({ ...request, releases: request.releases.map(value => value.id === "review" ? { ...value, publisher: "other" } : value) });
  ok(mismatch.status === "refused"); equal(mismatch.reason, "artifact-metadata-mismatch");
  const reversed = runtime.plan({ ...request, releases: [...request.releases].reverse(), plugins: [...request.plugins].reverse() });
  ok(reversed.status === "planned"); equal(reversed.canonical, selected.canonical);
  for (const bad of [release("review", "1.0.0", { publisher: "impostor", pointOffers: [offer] }),
    release("review", "1.0.0", { pointOffers: [{ ...offer, dataRevision: 2 }] }),
    release("review", "1.0.0", { target: "wasm", pointOffers: [offer] }),
    release("review", "1.0.0", { pointOffers: [{ ...offer, operations: ["replace"] }] })]) {
    equal(runtime.plan(input([consumer, bad])).status, "refused");
  }
  equal(runtime.plan(input([release("consumer", "1.0.0", { pointRequirements: [requirement, { ...requirement, revision: 2 }] }), old, newer])).status, "refused");
});
test("unselected consumer versions do not constrain provider and optional never installs", () => {
  const alternative = release("consumer", "2.0.0", { pointRequirements: [{ ...requirement, revision: 2 }] });
  for (const version of ["1.0.0", "2.0.0"]) {
    const request = input([consumer, alternative, old, newer]);
    const result = runtime.plan({ ...request, roots: [{ id: "consumer", range: version }] }); ok(result.status === "planned");
    equal(result.entries.find(value => value.id === "review")?.version, version);
  }
  const optional = release("consumer", "1.0.0", { pointRequirements: [{ ...requirement, optional: true }] });
  const request = input([optional, old]);
  const skipped = runtime.plan(request); ok(skipped.status === "planned"); equal(skipped.entries.length, 1); equal(skipped.pointBindings[0]?.status, "absent");
  const bad = input([optional, release("review", "1.0.0", { pointOffers: [{ ...offer, operations: [] }] })]);
  equal(runtime.plan({ ...bad, roots: [...bad.roots, { id: "review", range: "*" }] }).status, "refused");
});
test("policy, host revision, exact prior and byte budget remain explicit", t => {
  const request = input([consumer, old]); const result = runtime.plan(request); ok(result.status === "planned");
  const prior = { policy: artifactPlannerPolicy, scope: request.scope, target: request.target, entries: result.entries, pointBindings: result.pointBindings };
  const restored = runtime.plan({ ...request, prior }); ok(restored.status === "planned"); deepEqual(restored.delta, []);
  const changed = { ...request, prior: { ...prior, pointBindings: [] } };
  const unauthorized = runtime.plan(changed); ok(unauthorized.status === "refused"); equal(unauthorized.reason, "invalid-prior-point-bindings");
  for (const policy of ["extension.artifact-planning/v1", "extension.artifact-planning/v2"]) {
    const refused = runtime.plan({ ...request, prior: { ...prior, policy } }); ok(refused.status === "refused"); equal(refused.reason, "unsupported-policy");
  }
  const stale = runtime.plan({ ...request, expectedRevision: "0" }); ok(stale.status === "refused"); equal(stale.reason, "stale-host-revision");
  const legacyRelease = (value: Release) => {
    const { pointOffers: _, pointRequirements, ...rest } = value;
    return { ...rest, extensions: pointRequirements.map(({ point, revision, operation }) => ({ point, revision, operation })) };
  };
  const legacy = { ...request, policy: "extension.artifact-planning/v2", releases: request.releases.map(legacyRelease),
    manifests: Object.fromEntries(request.releases.map(value => {
      const { digest, ...manifest } = legacyRelease(value);
      return [digest, JSON.stringify(manifest)];
    })) };
  t.diagnostic(`same finite two-release input: legacy projection ${new TextEncoder().encode(JSON.stringify(legacy)).byteLength} bytes; owner-bound ${new TextEncoder().encode(JSON.stringify(request)).byteLength} bytes; unchanged limit ${request.limits.bytes}`);
  let bytes = JSON.stringify(request).length;
  while (true) { const next = JSON.stringify({ ...request, limits: { ...request.limits, bytes } }).length; if (next === bytes) break; bytes = next; }
  equal(runtime.plan({ ...request, limits: { ...request.limits, bytes } }).status, "planned");
  const over = runtime.plan({ ...request, limits: { ...request.limits, bytes: bytes - 1 } }); ok(over.status === "refused"); equal(over.reason, "budget-exhausted");
});

test("several exact data bindings at one point revision do not grant Cartesian operations", () => {
  const count = { ...offer, operations: ["observe"], dataContract: "count" };
  const countRequirement = { ...requirement, operation: "observe", dataContract: "count" };
  const both = release("consumer", "1.0.0", { pointRequirements: [requirement, countRequirement] });
  const provider = release("review", "1.0.0", { pointOffers: [offer, count] });
  equal(runtime.plan(input([both, provider])).status, "planned");
  const host = release("consumer", "1.0.0", { pointRequirements: [requirement, countRequirement].map(value => ({ ...value, owner: { kind: "host" } })) });
  const hostInput = { ...input([host]), points: [offer, count].map(value => ({ ...value, id: value.point })) };
  equal(runtime.plan(hostInput).status, "planned");
  for (const invalid of [{ ...requirement, operation: "observe" }, { ...countRequirement, operation: "add" }]) {
    equal(runtime.plan(input([release("consumer", "1.0.0", { pointRequirements: [invalid] }), provider])).status, "refused");
    equal(runtime.plan({ ...hostInput, releases: hostInput.releases, points: [offer, count].map(value => ({ ...value, id: value.point, operations: value.operations === count.operations ? ["add"] : ["observe"] })) }).status, "refused");
  }
  const duplicate = runtime.plan(input([consumer, release("review", "1.0.0", { pointOffers: [offer, offer] })]));
  ok(duplicate.status === "refused"); equal(duplicate.reason, "ambiguous-provider");
  const duplicateHost = runtime.plan({ ...hostInput, points: [...hostInput.points, hostInput.points[0]!] });
  ok(duplicateHost.status === "refused"); equal(duplicateHost.reason, "ambiguous-provider");
  equal(runtime.plan(input([consumer, release("review", "1.0.0", { pointOffers: [{ ...offer, operations: ["add", "add"] }] })])).status, "refused");
  equal(runtime.plan(input([both, old, release("review", "2.0.0", { pointOffers: [count] })])).status, "refused");
});

test("prior bindings reject malformed or stale coordinates and retain exact equivalent rows", () => {
  const request = input([consumer, old]); const result = runtime.plan(request); ok(result.status === "planned");
  const prior = { policy: artifactPlannerPolicy, scope: request.scope, target: request.target, entries: result.entries, pointBindings: result.pointBindings };
  const binding = result.pointBindings[0]!;
  const malformed: unknown[] = [null, {}, { ...binding, consumer: undefined }, { ...binding, consumer: { ...binding.consumer, digest: "invalid" } },
    { ...binding, provider: { ...binding.provider, publisher: "impostor" } }, { ...binding, status: "absent" },
    { ...binding, requirement: { ...binding.requirement, operation: "other" } }, { ...binding, requirement: { ...binding.requirement, extra: true } }];
  for (const row of malformed) {
    // JSON simulates the untrusted stored boundary without weakening production types.
    const changed: PlannerInput = JSON.parse(JSON.stringify({ ...request, prior: { ...prior, pointBindings: [row] } }));
    const probe = plan(changed, { solve: () => { throw new Error("unexpected-solver-invocation"); }, memoryBytes: () => 0, calls: () => 0 });
    ok(probe.status === "refused"); equal(probe.reason, "invalid-prior-point-bindings");
    const refused = runtime.plan(changed); ok(refused.status === "refused"); equal(refused.reason, "invalid-prior-point-bindings"); equal(refused.turns, 0);
  }
  const equivalent: PlannerInput = JSON.parse(JSON.stringify({ ...request, prior }, (_key, value: unknown) =>
    typeof value === "object" && value !== null && !Array.isArray(value) ? Object.fromEntries(Object.entries(value).reverse()) : value));
  const restored = runtime.plan(equivalent); ok(restored.status === "planned"); deepEqual(restored.delta, []);
  const optional = release("consumer", "1.0.0", { pointRequirements: [{ ...requirement, optional: true }] });
  const optionalInput = input([optional, old]); const skipped = runtime.plan(optionalInput); ok(skipped.status === "planned");
  const next = { ...optionalInput, prior: { ...prior, entries: skipped.entries, pointBindings: skipped.pointBindings },
    roots: [...optionalInput.roots, { id: "review", range: "1.0.0" }] };
  const denied = runtime.plan(next); ok(denied.status === "refused"); equal(denied.reason, "change-set-exceeded");
  const permitted = runtime.plan({ ...next, changes: { ...next.changes, rebind: ["consumer"] } });
  ok(permitted.status === "planned"); deepEqual(permitted.delta, [{ id: "consumer", action: "rebind" }, { id: "review", action: "add" }]);
});
