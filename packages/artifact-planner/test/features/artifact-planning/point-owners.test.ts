import { equal, ok, deepEqual } from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { artifactPlannerPolicy, createArtifactPlanner, readReleaseManifest, type PlannerInput, type Release, type PointRequirement, type PointOffer } from "../../../src/features/artifact-planning/index.ts";
const offer: PointOffer = { point: "checks", revision: 1, operations: ["add"], dataContract: "check", dataRevision: 1 };
const requirement: PointRequirement = { contributionId: "check", owner: { kind: "plugin", publisher: "review-team", id: "review" }, point: "checks", revision: 1,
  operation: "add", dataContract: "check", dataRevision: 1, optional: false };
function release(id: string, version: string, extra: Partial<Release> = {}): Release {
  return { publisher: "review-team", id, version, target: "node", digest: "", requires: extra.pointRequirements?.some(value => !value.optional && value.owner.kind === "plugin") ? [{ id: "review", range: ">=1.0.0 <4.0.0" }] : [], host: [], peers: [], optional: [], provides: [],
    pointOffers: [], pointRequirements: [], permissions: [], ...extra };
}
function input(values: readonly Release[]): PlannerInput {
  const manifestEntries: [string, string][] = [];
  const releases = values.map((value, index) => {
    const { digest: _, ...manifest } = value;
    const digest = `sha256:${String(index + 1).repeat(64)}`;
    const encoded = JSON.stringify(manifest); manifestEntries.push([digest, encoded]);
    return readReleaseManifest(encoded, digest);
  });
  return { policy: artifactPlannerPolicy, snapshot: "test", window: "finite", complete: true, plugins: [...new Set(values.map(value => value.id))],
    releases, manifests: Object.fromEntries(manifestEntries), scope: "test", target: "node", expectedRevision: "1", hostRevision: "1", roots: [{ id: "consumer", range: "*" }],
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
  equal(selected.pointBindings.at(0)?.provider?.version, "1.0.0");
  const pinned = runtime.plan({ ...request, roots: [...request.roots, { id: "review", range: "2.0.0" }],
    points: [{ id: "checks", ...offer }] });
  equal(pinned.status, "refused");
  equal(Object.isFrozen(selected.pointBindings.at(0)?.requirement.owner), true);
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
  equal(runtime.plan(input([release("consumer", "1.0.0", { pointRequirements: [requirement, { ...requirement, contributionId: "revision-two", revision: 2 }] }), old, newer])).status, "refused");
});
test("unselected consumer versions do not constrain provider and optional never installs", () => {
  const alternative = release("consumer", "2.0.0", { pointRequirements: [{ ...requirement, contributionId: "revision-two", revision: 2 }] });
  for (const version of ["1.0.0", "2.0.0"]) {
    const request = input([consumer, alternative, old, newer]);
    const result = runtime.plan({ ...request, roots: [{ id: "consumer", range: version }] }); ok(result.status === "planned");
    equal(result.entries.find(value => value.id === "review")?.version, version);
  }
  const optional = release("consumer", "1.0.0", { pointRequirements: [{ ...requirement, optional: true }] });
  const request = input([optional, old]);
  const skipped = runtime.plan(request); ok(skipped.status === "planned"); equal(skipped.entries.length, 1); equal(skipped.pointBindings.at(0)?.status, "absent");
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
  // @ts-expect-error A legacy release deliberately lacks the v3 owner-bound fields.
  const legacyResult = runtime.plan(legacy);
  ok(legacyResult.status === "refused"); equal(legacyResult.reason, "unsupported-policy");
  t.diagnostic(`same finite two-release input: legacy projection ${new TextEncoder().encode(JSON.stringify(legacy)).byteLength} bytes; owner-bound ${new TextEncoder().encode(JSON.stringify(request)).byteLength} bytes; unchanged limit ${request.limits.bytes}`);
  let bytes = JSON.stringify(request).length;
  while (true) { const next = JSON.stringify({ ...request, limits: { ...request.limits, bytes } }).length; if (next === bytes) break; bytes = next; }
  equal(runtime.plan({ ...request, limits: { ...request.limits, bytes } }).status, "planned");
  const over = runtime.plan({ ...request, limits: { ...request.limits, bytes: bytes - 1 } }); ok(over.status === "refused"); equal(over.reason, "budget-exhausted");
});

test("several exact data bindings at one point revision do not grant Cartesian operations", () => {
  const count: PointOffer = { ...offer, operations: ["observe"], dataContract: "count" };
  const countRequirement: PointRequirement = { ...requirement, contributionId: "count", operation: "observe", dataContract: "count" };
  const both = release("consumer", "1.0.0", { pointRequirements: [requirement, countRequirement] });
  const provider = release("review", "1.0.0", { pointOffers: [offer, count] });
  equal(runtime.plan(input([both, provider])).status, "planned");
  const host = release("consumer", "1.0.0", { pointRequirements: [requirement, countRequirement].map(value => ({ ...value, owner: { kind: "host" } })) });
  const hostInput = { ...input([host]), points: [offer, count].map(value => ({ ...value, id: value.point })) };
  equal(runtime.plan(hostInput).status, "planned");
  for (const invalid of [{ ...requirement, operation: "observe" } satisfies PointRequirement, { ...countRequirement, operation: "add" } satisfies PointRequirement]) {
    equal(runtime.plan(input([release("consumer", "1.0.0", { pointRequirements: [invalid] }), provider])).status, "refused");
    equal(runtime.plan({ ...hostInput, releases: hostInput.releases, points: [offer, count].map(value => ({ ...value, id: value.point, operations: value.operations === count.operations ? ["add"] : ["observe"] })) }).status, "refused");
  }
  const duplicate = runtime.plan(input([consumer, release("review", "1.0.0", { pointOffers: [offer, offer] })]));
  ok(duplicate.status === "refused"); equal(duplicate.reason, "ambiguous-provider");
  const duplicateHost = runtime.plan({ ...hostInput, points: [...hostInput.points, hostInput.points.at(0)!] });
  ok(duplicateHost.status === "refused"); equal(duplicateHost.reason, "ambiguous-provider");
  equal(runtime.plan(input([consumer, release("review", "1.0.0", { pointOffers: [{ ...offer, operations: ["add", "add"] }] })])).status, "refused");
  equal(runtime.plan(input([both, old, release("review", "2.0.0", { pointOffers: [count] })])).status, "refused");
});

test("prior bindings reject malformed or stale coordinates and retain exact equivalent rows", () => {
  const request = input([consumer, old]); const result = runtime.plan(request); ok(result.status === "planned");
  const prior = { policy: artifactPlannerPolicy, scope: request.scope, target: request.target, entries: result.entries, pointBindings: result.pointBindings };
  const binding = result.pointBindings.at(0)!;
  const malformed: unknown[] = [null, {}, { ...binding, consumer: undefined }, { ...binding, consumer: { ...binding.consumer, digest: "invalid" } },
    { ...binding, provider: { ...binding.provider, publisher: "impostor" } }, { ...binding, status: "absent" },
    { ...binding, requirement: { ...binding.requirement, operation: "other" } }, { ...binding, requirement: { ...binding.requirement, extra: true } }];
  for (const row of malformed) {
    // JSON simulates the untrusted stored boundary without weakening production types.
    const changed: PlannerInput = JSON.parse(JSON.stringify({ ...request, prior: { ...prior, pointBindings: [row] } }));
    const probe = runtime.plan(changed);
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

test("P1-P4: upper root resolves the concrete consumer version and intersects all owner bindings", () => {
  const c2 = release("consumer", "2.0.0", { pointRequirements: [{ ...requirement, revision: 2 }] });
  const upper = (version: string) => release("upper", "1.0.0", { requires: [{ id: "consumer", range: version }] });
  for (const reversed of [false, true]) {
    for (const version of ["1.0.0", "2.0.0"]) {
      const values = [upper(version), consumer, c2, old, newer];
      const request = input(reversed ? values.reverse() : values);
      const selected = runtime.plan({ ...request, roots: [{ id: "upper", range: "1.0.0" }], changes: { ...request.changes, add: [...request.changes.add, "upper"] } });
      ok(selected.status === "planned"); equal(selected.entries.find(value => value.id === "review")?.version, version);
    }
  }
  const pair = release("consumer", "1.0.0", { pointRequirements: [requirement, { ...requirement, contributionId: "second", revision: 2 }] });
  equal(runtime.plan(input([pair, old, newer])).status, "refused");
  const third = release("review", "3.0.0", { pointOffers: [offer, { ...offer, revision: 2 }] });
  const selected = runtime.plan(input([pair, old, newer, third])); ok(selected.status === "planned");
  equal(selected.entries.find(value => value.id === "review")?.version, "3.0.0");
});

test("P5: omissions retain contribution identity, reason and the selected provider without installing one", () => {
  const optional = release("consumer", "1.0.0", { pointRequirements: [{ ...requirement, optional: true }] });
  const absent = runtime.plan(input([optional, old])); ok(absent.status === "planned");
  equal(absent.pointBindings.at(0)?.status, "absent"); equal(absent.pointBindings.at(0)?.reason, "owner-absent");
  equal(absent.pointBindings.at(0)?.requirement.contributionId, "check"); equal(absent.pointBindings.at(0)?.provider, undefined);
  for (const [provider, reason] of [
    [newer, "point-absent"],
    [release("review", "1.0.0", { pointOffers: [{ ...offer, dataRevision: 2 }] }), "binding-absent"],
  ] as const) {
    const request = input([optional, provider]);
    const selected = runtime.plan({ ...request, roots: [...request.roots, { id: "review", range: "*" }] });
    ok(selected.status === "planned"); equal(selected.pointBindings.at(0)?.reason, reason);
    equal(selected.pointBindings.at(0)?.provider?.digest, selected.entries.find(value => value.id === "review")?.digest);
    const prior = { policy: artifactPlannerPolicy, scope: request.scope, target: request.target, entries: selected.entries, pointBindings: selected.pointBindings };
    equal(runtime.plan({ ...request, roots: [...request.roots, { id: "review", range: "*" }], prior }).status, "planned");
    for (const tampered of [prior.pointBindings.map(value => ({ ...value, reason: "owner-absent" })), [...prior.pointBindings, ...prior.pointBindings]]) {
      const malformed: PlannerInput = JSON.parse(JSON.stringify({ ...request, prior: { ...prior, pointBindings: tampered } }));
      const refused = runtime.plan(malformed);
      ok(refused.status === "refused"); equal(refused.reason, "invalid-prior-point-bindings");
    }
  }
});

test("P6-P7: identities, explicit owner ranges, host basis and replacement consent stay distinct", () => {
  for (const [request, reason] of [
    [input([release("consumer", "1.0.0", { requires: [], pointRequirements: [requirement] }), old]), "missing-owner-range"],
    [input([release("consumer", "1.0.0", { pointRequirements: [requirement, requirement] }), old]), "duplicate-contribution-id"],
    [input([consumer, old, release("review", "2.0.0", { publisher: "foreign" })]), "ambiguous-publisher"],
    [input([release("consumer", "1.0.0", { pointRequirements: [requirement, { ...requirement, contributionId: "foreign", optional: true, owner: { kind: "host" } }] }), old]), "ambiguous-point-owner"],
  ] as const) {
    const refused = runtime.plan(request);
    ok(refused.status === "refused"); equal(refused.reason, reason); equal(refused.turns, 0);
  }
  const request = input([consumer, old]); const selected = runtime.plan(request); ok(selected.status === "planned");
  const prior = { policy: artifactPlannerPolicy, scope: request.scope, target: request.target, entries: selected.entries, pointBindings: selected.pointBindings };
  const replaced = input([consumer, release("review", "2.0.0", { pointOffers: [offer] })]);
  const noConsent = runtime.plan({ ...replaced, prior }); ok(noConsent.status === "refused");
  const replacement = runtime.plan({ ...replaced, prior, changes: { ...replaced.changes, replace: ["review", "consumer"] } });
  ok(replacement.status === "planned"); deepEqual(replacement.delta, [{ id: "review", action: "replace" }]);
  const impostor = input([consumer, release("review", "2.0.0", { publisher: "foreign", pointOffers: [offer] })]);
  const forbidden = runtime.plan({ ...impostor, prior, changes: { ...impostor.changes, replace: ["review"] } });
  ok(forbidden.status === "refused"); equal(forbidden.reason, "publisher-change-forbidden");
  const host = release("consumer", "1.0.0", { pointRequirements: [{ ...requirement, owner: { kind: "host" } }] });
  const hostInput = { ...input([host]), points: [{ id: offer.point, ...offer }] };
  const initial = runtime.plan(hostInput); ok(initial.status === "planned"); equal(initial.pointBindings.at(0)?.hostRevision, "1");
  const oldBasis = runtime.plan({ ...hostInput, hostRevision: "2" }); ok(oldBasis.status === "refused"); equal(oldBasis.reason, "stale-host-revision");
  const fresh = runtime.plan({ ...hostInput, hostRevision: "2", expectedRevision: "2", prior: { ...prior, entries: initial.entries, pointBindings: initial.pointBindings } });
  ok(fresh.status === "planned"); equal(fresh.pointBindings.at(0)?.hostRevision, "2"); deepEqual(fresh.delta, []);
});

test("optional cross-operation compatibility follows contract identity before its revision", () => {
  const wanted = { ...requirement, optional: true, dataRevision: 2 };
  for (const owner of ["host", "plugin"] as const) {
    for (const [offers, forbidden] of [
      [[{ ...offer, dataContract: "other" }, { ...offer, operations: ["observe"] }], true],
      [[offer, { ...offer, dataRevision: 2, operations: ["observe"] }], false],
    ] as const) {
      const requirements = [{ ...wanted, owner: owner === "host" ? { kind: "host" as const } : wanted.owner }];
      const request = input([release("consumer", "1.0.0", { pointRequirements: requirements }),
        release("review", "1.0.0", { pointOffers: offers })]);
      const result = runtime.plan({ ...request, roots: [...request.roots, { id: "review", range: "1.0.0" }],
        points: owner === "host" ? offers.map(value => ({ ...value, id: value.point })) : [] });
      if (forbidden) {
        ok(result.status === "refused"); equal(result.reason, owner === "host" ? "unsatisfiable" : "incompatible-point-binding");
      } else {
        ok(result.status === "planned"); equal(result.pointBindings.at(0)?.status, "absent"); equal(result.pointBindings.at(0)?.reason, "binding-absent");
      }
    }
  }
});

test("malformed Host data contract refuses before the solver", () => {
  for (const dataContract of [undefined, null, 1, ""]) {
    // Deliberately cross the typed boundary to exercise malformed non-TypeScript input.
    const point = { id: "checks", ...offer, dataContract } as PlannerInput["points"][number];
    const result = runtime.plan({ ...input([consumer, old]), points: [point] });
    ok(result.status === "refused"); equal(result.reason, "invalid-point-data-contract"); equal(result.turns, 0);
  }
});

test("installing and removing consumers authorizes additions/removals without redundant rebinding", () => {
  for (const binding of [requirement, { ...requirement, optional: true }, { ...requirement, revision: 2, optional: true }]) {
    const base = input([release("consumer", "1.0.0", { pointRequirements: [binding] }), old]);
    const providerOnly = runtime.plan({ ...base, roots: [{ id: "review", range: "*" }] }); ok(providerOnly.status === "planned");
    const prior = { policy: artifactPlannerPolicy, scope: base.scope, target: base.target, entries: providerOnly.entries, pointBindings: providerOnly.pointBindings };
    const installed = runtime.plan({ ...base, roots: [{ id: "consumer", range: "*" }, { id: "review", range: "*" }], prior,
      changes: { add: ["consumer"], remove: [], replace: [] } });
    ok(installed.status === "planned"); deepEqual(installed.delta, [{ id: "consumer", action: "add" }]);
    const removed = runtime.plan({ ...base, roots: [{ id: "review", range: "*" }], prior: { ...prior, entries: installed.entries, pointBindings: installed.pointBindings },
      changes: { add: [], remove: ["consumer"], replace: [] } });
    ok(removed.status === "planned"); deepEqual(removed.delta, [{ id: "consumer", action: "remove" }]);
  }
});

test("replacing an optional provider with changed point support still requires explicit rebind", () => {
  const optional = release("consumer", "1.0.0", { pointRequirements: [{ ...requirement, optional: true }] });
  const request = input([optional, old, release("review", "2.0.0")]);
  const initial = runtime.plan({ ...request, roots: [...request.roots, { id: "review", range: "1.0.0" }] }); ok(initial.status === "planned");
  const next = { ...request, roots: [...request.roots, { id: "review", range: "2.0.0" }],
    prior: { policy: artifactPlannerPolicy, target: request.target, scope: request.scope, entries: initial.entries, pointBindings: initial.pointBindings },
    changes: { add: [], remove: [], replace: ["review"] } };
  const refused = runtime.plan(next); ok(refused.status === "refused"); equal(refused.reason, "change-set-exceeded");
  const rebound = runtime.plan({ ...next, changes: { ...next.changes, rebind: ["consumer"] } }); ok(rebound.status === "planned");
  equal(rebound.pointBindings.at(0)?.status, "absent"); equal(rebound.pointBindings.at(0)?.reason, "point-absent");
  deepEqual(rebound.delta, [{ id: "consumer", action: "rebind" }, { id: "review", action: "replace" }]);
});

test("malformed Host operation collections refuse before the solver", () => {
  for (const operations of [undefined, null, 1, "add", {}, [1], [null], [""], ["execute"], Array.from({ length: 257 }, () => "add")]) {
    // Deliberately exercise the untyped Host boundary with a plain record.
    const point = { id: "checks", ...offer, operations } as PlannerInput["points"][number];
    const result = runtime.plan({ ...input([consumer, old]), points: [point] });
    ok(result.status === "refused"); equal(result.reason, "invalid-point-operations"); equal(result.turns, 0);
  }
});
