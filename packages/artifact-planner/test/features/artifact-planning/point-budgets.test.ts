import { deepEqual, equal, ok, throws } from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { artifactPlannerPolicy, createArtifactPlanner, readReleaseManifest, type PlannerInput, type PointRequirement } from "../../../src/features/artifact-planning/index.ts";

const digest = `sha256:${"7".repeat(64)}`;
const providerDigest = `sha256:${"8".repeat(64)}`;
const requirement: PointRequirement = { contributionId: "rule", owner: { kind: "plugin", publisher: "publisher", id: "provider" },
  point: "checks", revision: 1, operation: "add", dataContract: "rule", dataRevision: 1, optional: true };
const common = { publisher: "publisher", version: "1.0.0", target: "node", requires: [], host: [], peers: [], optional: [], provides: [], permissions: [] };
const encoded = (requirements: readonly PointRequirement[]) => JSON.stringify({ ...common, id: "consumer", pointOffers: [], pointRequirements: requirements });
const bytes = (value: unknown) => new TextEncoder().encode(JSON.stringify(value)).byteLength;
const runtime = await createArtifactPlanner(Uint8Array.from(await readFile(new URL("../../../dist/solver.wasm", import.meta.url))));

test("P8: contribution identities and provider coordinates keep the closed 256-character boundary", () => {
  const fields = ["contributionId", "point", "dataContract", "publisher", "id"] as const;
  for (const field of fields) {
    const build = (length: number): PointRequirement => field === "publisher" || field === "id"
      ? { ...requirement, owner: { kind: "plugin", publisher: "publisher", id: "provider", ...Object.fromEntries([[field, "x".repeat(length)]]) } }
      : { ...requirement, ...Object.fromEntries([[field, "x".repeat(length)]]) };
    const accepted = readReleaseManifest(encoded([build(256)]), digest);
    equal(accepted.pointRequirements.length, 1);
    throws(() => readReleaseManifest(encoded([build(257)]), digest), /invalid-release-manifest/u, field);
  }
  for (const length of [1, 256, 257]) {
    const unknownOperation = JSON.stringify({ ...common, id: "consumer", pointOffers: [],
      pointRequirements: [{ ...requirement, operation: "x".repeat(length) }] });
    throws(() => readReleaseManifest(unknownOperation, digest), /invalid-release-manifest/u);
  }
});

test("P8: 256 captured contribution requirements parse, and the 257th refuses without widening manifest bytes", () => {
  const requirements = Array.from({ length: 256 }, (_, index) => ({ ...requirement, contributionId: `rule-${index}` }));
  const atLimit = encoded(requirements);
  ok(new TextEncoder().encode(atLimit).byteLength < 65_536);
  equal(readReleaseManifest(atLimit, digest).pointRequirements.length, 256);
  throws(() => readReleaseManifest(encoded([...requirements, { ...requirement, contributionId: "rule-256" }]), digest), /invalid-release-manifest/u);
  const exactly = atLimit + " ".repeat(65_536 - new TextEncoder().encode(atLimit).byteLength);
  equal(readReleaseManifest(exactly, digest).pointRequirements.length, 256);
  throws(() => readReleaseManifest(exactly + " ", digest), /budget-exhausted/u);
});

function profile(count: number): PlannerInput {
  const requirements = Array.from({ length: count }, (_, index): PointRequirement => {
    const contributionId = `rule-${index}`;
    switch (index % 5) {
      case 0: return { ...requirement, contributionId };
      case 1: return { ...requirement, contributionId, owner: { kind: "plugin", publisher: "absent", id: "absent" }, point: "absent/checks" };
      case 2: return { ...requirement, contributionId, revision: 2 };
      case 3: return { ...requirement, contributionId, dataContract: "other-rule" };
      default: return { ...requirement, contributionId, owner: { kind: "host" }, point: "host/checks" };
    }
  });
  const consumer = encoded(requirements);
  const provider = JSON.stringify({ ...common, id: "provider", pointOffers: [{ point: "checks", revision: 1, operations: ["add"], dataContract: "rule", dataRevision: 1 }], pointRequirements: [] });
  return { policy: artifactPlannerPolicy, snapshot: "test/budget", window: "finite", complete: true,
    plugins: ["consumer", "provider"], releases: [readReleaseManifest(consumer, digest), readReleaseManifest(provider, providerDigest)],
    manifests: Object.fromEntries([[digest, consumer], [providerDigest, provider]]), scope: "test", target: "node", hostRevision: "host/1", expectedRevision: "host/1",
    roots: [{ id: "consumer", range: "1.0.0" }, { id: "provider", range: "1.0.0" }], bundles: [], capabilities: [], peerBindings: {}, points: [], denied: [],
    changes: { add: ["consumer", "provider"], remove: [], replace: [] },
    limits: { bytes: 65_536, candidates: 2, packages: 2, edges: 256, depth: 2, turns: 100, diagnostics: 16 } };
}

test("P8 and bounded profile: actual selections and omissions fit the unchanged 64 KiB input ceiling", context => {
  let count = 5;
  while (bytes(profile(count + 1)) <= 65_536) count++;
  const request = profile(count);
  const selected = runtime.plan(request); ok(selected.status === "planned");
  equal(selected.pointBindings.length, count);
  deepEqual(JSON.parse(selected.canonical).pointBindings, selected.pointBindings);
  const [bound, ownerAbsent, pointAbsent, bindingAbsent, hostAbsent] = selected.pointBindings.slice().sort((a, b) =>
    Number(a.requirement.contributionId.slice(5)) - Number(b.requirement.contributionId.slice(5)));
  equal(bound?.status, "bound"); equal(bound?.provider?.digest, providerDigest);
  equal(ownerAbsent?.reason, "owner-absent"); equal(ownerAbsent?.provider, undefined);
  equal(pointAbsent?.reason, "point-absent"); equal(pointAbsent?.provider?.digest, providerDigest);
  equal(bindingAbsent?.reason, "binding-absent"); equal(bindingAbsent?.provider?.digest, providerDigest);
  equal(hostAbsent?.hostRevision, "host/1"); equal(hostAbsent?.reason, "point-absent");
  const extra = runtime.plan(profile(count + 1)); ok(extra.status === "refused");
  equal(extra.reason, "budget-exhausted"); deepEqual(extra.details, ["bytes"]); equal(extra.turns, 0);
  deepEqual(runtime.plan(profile(count + 1)), extra);
  const exact = { ...request, snapshot: request.snapshot + "x".repeat(65_536 - bytes(request)) };
  equal(bytes(exact), 65_536); equal(runtime.plan(exact).status, "planned");
  const oneByte = runtime.plan({ ...exact, snapshot: exact.snapshot + "x" }); ok(oneByte.status === "refused");
  equal(oneByte.reason, "budget-exhausted"); deepEqual(oneByte.details, ["bytes"]); equal(oneByte.turns, 0);
  context.diagnostic(`TEST only: ${count} contributions, ${selected.entries.length} selected releases, input ${bytes(request)} bytes, consumer manifest ${new TextEncoder().encode(new Map(Object.entries(request.manifests)).get(digest)!).byteLength} bytes, canonical ${new TextEncoder().encode(selected.canonical).byteLength} bytes; contribution ${count + 1} requires ${bytes(profile(count + 1))} input bytes and refuses at unchanged 65536-byte ceiling. No broad scale claim.`);
});

test("P8: selected provider identity retains its full bounded coordinates in canonical bindings", () => {
  const build = (length: number): PlannerInput => {
    const id = "p".repeat(length);
    const publisher = "n".repeat(256);
    const consumer = encoded([{ ...requirement, owner: { kind: "plugin", publisher, id } }]);
    const provider = JSON.stringify({ ...common, id, publisher, pointOffers: [{ point: "checks", revision: 1, operations: ["add"], dataContract: "rule", dataRevision: 1 }], pointRequirements: [] });
    const base = profile(1);
    return { ...base, plugins: ["consumer", id], roots: [{ id: "consumer", range: "1.0.0" }, { id, range: "1.0.0" }],
      releases: [readReleaseManifest(consumer, digest), readReleaseManifest(provider, providerDigest)], manifests: Object.fromEntries([[digest, consumer], [providerDigest, provider]]),
      changes: { ...base.changes, add: ["consumer", id] } };
  };
  const accepted = runtime.plan(build(200)); ok(accepted.status === "planned");
  const provider = accepted.pointBindings.at(0)?.provider; equal(provider?.id.length, 200); equal(provider?.publisher.length, 256);
  deepEqual(JSON.parse(accepted.canonical).pointBindings.at(0).provider, provider);
  const refused = runtime.plan(build(201)); ok(refused.status === "refused");
  equal(refused.reason, "invalid-release-identity"); equal(refused.turns, 0);
});
