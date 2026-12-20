import type { ContributionOperation } from "@extension-foundation/core";
import type { ArtifactPlanner, PlannerInput, PlanResult, Release, Requirement } from "@extension-foundation/artifact-planner";
import type { ObservedPlanner } from "./observed-planner.ts";

// Deliberately handwritten wire fixture: expected outcomes never call the producer's encoder.
const acceptedPolicy = "extension.artifact-planning/v3";
function releaseManifest(release: Release): string {
  return JSON.stringify({ publisher: release.publisher, id: release.id, version: release.version, target: release.target,
    requires: release.requires, host: release.host, peers: release.peers, optional: release.optional,
    provides: release.provides, pointOffers: release.pointOffers, pointRequirements: release.pointRequirements, permissions: release.permissions });
}

const pointRequirement = (revision: number, operation: ContributionOperation) => ({ contributionId: "public/review",
  owner: { kind: "host" as const }, point: "public/review", revision, operation,
  dataContract: "public/review-options", dataRevision: 1, optional: false });
const requirement = (id: string, range = "*"): Requirement => ({ id, range });
/** Synthetic catalog identities, not a claim of signed OCI artifact verification. */
function release(id: string, version: string, serial: number, extra: Partial<Release> = {}): Release {
  return { publisher: "fixture", id, version, target: "node", digest: "sha256:" + serial.toString(16).padStart(64, "0"),
    requires: [], host: [], peers: [], optional: [], provides: [], pointOffers: [], pointRequirements: [], permissions: [], ...extra };
}
function input(releases: readonly Release[], roots: readonly Requirement[], extra: Partial<PlannerInput> = {}): PlannerInput {
  const plugins = [...new Set(releases.map(value => value.id))];
  return { policy: acceptedPolicy, snapshot: "catalog/closed-1", window: "explicit-listed-releases", complete: true, plugins, releases,
    manifests: Object.fromEntries(releases.map(value => [value.digest, releaseManifest(value)])),
    scope: "host/fixture", target: "node", expectedRevision: "revision/1", hostRevision: "revision/1", roots,
    bundles: [], capabilities: [], peerBindings: {}, points: [], denied: [], changes: { add: plugins, replace: [], remove: [] },
    limits: { bytes: 2_097_152, candidates: 1_000, packages: 1_000, edges: 5_000, depth: 128, turns: 20_000, diagnostics: 256 }, ...extra };
}
function demand(condition: boolean, name: string): void { if (!condition) { throw new Error(name); } }
const versions = (result: PlanResult): string => result.status === "planned" ? result.entries.map(value => value.id + "@" + value.version).join(",") : "refused:" + result.reason;
function entry(value: Release) { return { publisher: value.publisher, id: value.id, version: value.version, target: value.target, digest: value.digest }; }
export interface Scenario { readonly name: string; readonly input: PlannerInput; readonly expected: string;
  readonly check?: (result: PlanResult) => void; readonly withoutSolver?: true }

const exactOptional = (expected: readonly unknown[]) => (result: PlanResult): void => {
  demand(result.status === "planned", "optional-plan-required");
  if (result.status !== "planned") return;
  demand(JSON.stringify(result.optional) === JSON.stringify(expected), "exact-optional-outcome");
  const canonical: unknown = JSON.parse(result.canonical);
  demand(typeof canonical === "object" && canonical !== null && "optional" in canonical &&
    JSON.stringify(canonical.optional) === JSON.stringify(expected), "canonical-optional-outcome");
  for (const row of result.optional) {
    demand(Object.isFrozen(row), "immutable-optional-outcome");
    if (row.provider !== undefined) {
      demand(Object.isFrozen(row.provider), "immutable-optional-provider");
      let refused = false;
      try { Object.defineProperty(row.provider, "kind", { value: "rewritten" }); } catch { refused = true; }
      demand(refused, "optional-provider-mutation-refused");
    }
  }
};

export function scenarios(): readonly Scenario[] {
  const d1 = release("D", "1.0.0", 1); const d2 = release("D", "2.0.0", 2);
  const a1 = release("A", "1.0.0", 3, { requires: [requirement("D", "^1")] });
  const a2 = release("A", "2.0.0", 4, { requires: [requirement("D", "^2")] });
  const b = release("B", "1.0.0", 5, { requires: [requirement("D", "^1")] });
  const diamond = input([a2, b, d1, a1, d2], [requirement("A"), requirement("B", "1.0.0")]);
  const noOptional = release("A", "1.0.0", 6, { optional: [requirement("optional/api", "^1")] });
  const peer1 = release("P", "1.0.0", 7, { provides: [{ id: "peer/api", version: "1.0.0" }] });
  const peer2 = release("P", "2.0.0", 8, { provides: [{ id: "peer/api", version: "2.0.0" }] });
  const needsPeer1 = release("A", "1.0.0", 9, { peers: [requirement("peer/api", "^1")] });
  const needsPeer2 = release("A", "2.0.0", 10, { peers: [requirement("peer/api", "^2")] });
  const z = release("Z", "1.0.0", 11, { requires: [requirement("D", "^1")] });
  const prior = { policy: acceptedPolicy, target: "node", scope: "host/fixture", pointBindings: [], entries: [a1, d1, z].map(entry) };
  const cyclicA = release("A", "2.0.0", 12, { requires: [requirement("B", "1.0.0")] });
  const acyclicA = release("A", "1.0.0", 13);
  const cyclicB = release("B", "1.0.0", 14, { requires: [requirement("A", "^2")] });
  const initial = release("A", "1.0.0", 15);
  const addition = input([initial, a2, d2], [requirement("A", "2.0.0")], {
    prior: { policy: acceptedPolicy, target: "node", scope: "host/fixture", pointBindings: [], entries: [entry(initial)] }, changes: { add: [], replace: ["A"], remove: [] } });
  const pr1 = release("A", "1.2.3-beta.1", 16); const pr2 = release("A", "1.3.0-beta.1", 17);
  const stable = release("A", "1.2.3", 18);
  const permissioned = release("A", "1.0.0", 19, { requires: [requirement("D", "1.0.0")], permissions: ["document/read"] });
  const otherPeer = release("Q", "1.0.0", 32, { provides: [{ id: "peer/api", version: "1.0.0" }] });
  const peerUpdate = input([needsPeer1, peer1, otherPeer], [requirement("A"), requirement("P"), requirement("Q")], {
    peerBindings: { "peer/api": ["Q"] }, prior: { policy: acceptedPolicy, target: "node", scope: "host/fixture", pointBindings: [], entries: [needsPeer1, peer1, otherPeer].map(entry),
      peerBindings: { "peer/api": ["P"] } }, changes: { add: [], replace: [], remove: [] } });
  const reverseChain = input([initial, release("B", "1.0.0", 33, { requires: [requirement("A")] }),
    release("Z", "1.0.0", 34, { requires: [requirement("B")] })], [requirement("Z")]);
  const reversePeer = input([peer1, release("Z", "1.0.0", 35, { peers: [requirement("peer/api", "^1")] })],
    [requirement("Z"), requirement("P")], { peerBindings: { "peer/api": ["P"] } });
  const pointRevisions: PlannerInput["points"] = [
    { id: "public/review", revision: 2, operations: ["replace"], dataContract: "public/review-options", dataRevision: 1 },
    { id: "public/review", revision: 1, operations: ["add"], dataContract: "public/review-options", dataRevision: 1 },
  ];
  const oldPoint = release("A", "1.0.0", 36, { pointRequirements: [pointRequirement(1, "add")] });
  const newPoint = release("B", "1.0.0", 37, { pointRequirements: [pointRequirement(2, "replace")] });
  const mixedPoints = input([newPoint, oldPoint], [requirement("B"), requirement("A")], { points: pointRevisions });
  const optionalPeer = release("P", "1.0.0", 40, { provides: [{ id: "optional/api", version: "1.0.0" }] });
  const incompatibleOptionalPeer = release("P", "1.0.0", 41, { provides: [{ id: "optional/api", version: "2.0.0" }] });
  const namedHost = release("Host", "1.0.0", 42, { provides: [{ id: "optional/api", version: "1.0.0" }] });
  const optionalPeerQ = release("Q", "1.0.0", 43, { provides: [{ id: "optional/api", version: "1.0.0" }] });
  const hostCapability = [{ id: "optional/api", version: "1.0.0" }];
  const optionalRoute = { capabilities: hostCapability, peerBindings: { "optional/api": ["P"] } };
  const optionalUpdate = input([noOptional, optionalPeer, optionalPeerQ], [requirement("A"), requirement("P"), requirement("Q")], {
    capabilities: hostCapability, peerBindings: { "optional/api": ["Q"] },
    prior: { policy: acceptedPolicy, target: "node", scope: "host/fixture", pointBindings: [], entries: [noOptional, optionalPeer, optionalPeerQ].map(entry),
      peerBindings: { "optional/api": ["P"] } }, changes: { add: [], replace: [], remove: [] } });
  return [
    { name: "retired-input-policy-refuses", input: { ...diamond, policy: "extension.artifact-planning/v1" },
      expected: "refused:unsupported-policy", withoutSolver: true },
    { name: "retired-prior-policy-refuses", input: { ...diamond, prior: { ...prior, policy: "extension.artifact-planning/v1" } },
      expected: "refused:unsupported-policy", withoutSolver: true },
    { name: "retired-v2-input-policy-refuses", input: { ...diamond, policy: "extension.artifact-planning/v2" },
      expected: "refused:unsupported-policy", withoutSolver: true },
    { name: "retired-v2-prior-policy-refuses", input: { ...diamond, prior: { ...prior, policy: "extension.artifact-planning/v2" } },
      expected: "refused:unsupported-policy", withoutSolver: true },
    { name: "unknown-input-policy-refuses", input: { ...diamond, policy: "extension.artifact-planning/v4" },
      expected: "refused:unsupported-policy", withoutSolver: true },
    { name: "unknown-prior-policy-refuses", input: { ...diamond, prior: { ...prior, policy: "extension.artifact-planning/v4" } },
      expected: "refused:unsupported-policy", withoutSolver: true },
    { name: "direct-and-transitive", input: input([a1, d1, d2], [requirement("A", "1.0.0")]), expected: "A@1.0.0,D@1.0.0" },
    { name: "opaque-object-key-identity", input: input([release("__proto__", "1.0.0", 32)], [requirement("__proto__")]), expected: "__proto__@1.0.0" },
    { name: "greedy-failure-diamond", input: diamond, expected: "A@1.0.0,B@1.0.0,D@1.0.0" },
    { name: "unsatisfiable-diamond", input: { ...diamond, roots: [requirement("A", "2.0.0"), requirement("B", "1.0.0")] },
      expected: "refused:unsatisfiable", check: result => {
        demand(result.status === "refused" && result.details.some(value => value.includes('"id":"A","version":"2.0.0"') && value.includes('"range":"^2"'))
          && result.details.some(value => value.includes('"id":"B"') && value.includes('"range":"^1"')), "independent-causal-diamond");
        demand(!JSON.stringify(result).includes('"ranks"'), "private-ranks-never-escape");
      } },
    { name: "fixed-host-pre-pruning", input: input([
      release("A", "2.0.0", 20, { host: [requirement("Host/api", "^2")] }),
      release("A", "1.0.0", 21, { host: [requirement("Host/api", "^1")] })], [requirement("A")],
    { capabilities: [{ id: "Host/api", version: "1.5.0" }] }), expected: "A@1.0.0" },
    { name: "variable-explicit-peer", input: input([needsPeer2, needsPeer1, peer2, peer1], [requirement("A"), requirement("P", "1.0.0")],
      { peerBindings: { "peer/api": ["P"] } }), expected: "A@1.0.0,P@1.0.0" },
    { name: "peer-must-not-install-provider", input: input([needsPeer1, peer1], [requirement("A")],
      { peerBindings: { "peer/api": ["P"] } }), expected: "refused:unsatisfiable", check: result =>
      demand(result.status === "refused" && result.details.some(value => value.includes("missing-peer:peer/api")), "missing-peer-explicit") },
    { name: "prior-transitive-does-not-establish-peer-presence", input: input([needsPeer1, peer1], [requirement("A")], {
      peerBindings: { "peer/api": ["P"] }, prior: { policy: acceptedPolicy, target: "node", scope: "host/fixture", pointBindings: [], entries: [entry(peer1)] } }), expected: "refused:unsatisfiable" },
    { name: "required-peer-functional-cycle", input: input([needsPeer1, release("P", "1.0.0", 31, {
      provides: [{ id: "peer/api", version: "1.0.0" }], requires: [requirement("A")] })], [requirement("A"), requirement("P")],
    { peerBindings: { "peer/api": ["P"] } }), expected: "refused:unsupported-selected-cycle" },
    { name: "provider-rebinding-needs-allowed-delta", input: peerUpdate, expected: "refused:change-set-exceeded" },
    { name: "explicitly-authorized-provider-rebinding", input: { ...peerUpdate, changes: { ...peerUpdate.changes, rebind: ["peer/api"] } },
      expected: "A@1.0.0,P@1.0.0,Q@1.0.0", check: result => demand(result.status === "planned" && result.delta.length === 1
        && result.delta[0]?.action === "rebind" && result.delta[0].id === "peer/api", "exact-binding-delta") },
    { name: "optional-absence", input: input([noOptional, peer1], [requirement("A")]), expected: "A@1.0.0", check: result =>
      demand(result.status === "planned" && result.optional[0]?.status === "absent" && result.entries.length === 1, "optional-does-not-install") },
    { name: "optional-present-denied", input: input([noOptional], [requirement("A")], {
      capabilities: [{ id: "optional/api", version: "1.0.0" }], denied: ["optional/api"] }), expected: "A@1.0.0", check: result =>
      demand(result.status === "planned" && result.optional[0]?.status === "denied", "denied-is-not-absence") },
    { name: "optional-present-incompatible", input: input([noOptional], [requirement("A")], {
      capabilities: [{ id: "optional/api", version: "2.0.0" }] }), expected: "A@1.0.0", check: result =>
      demand(result.status === "planned" && result.optional[0]?.status === "incompatible", "incompatible-is-not-absence") },
    { name: "optional-explicit-peer-overlapping-host", input: input([noOptional, optionalPeer], [requirement("A"), requirement("P")], optionalRoute),
      expected: "A@1.0.0,P@1.0.0", check: exactOptional([
        { owner: "A", capability: "optional/api", status: "bound", provider: { kind: "plugin", id: "P" } },
      ]) },
    { name: "optional-explicit-peer-ignores-incompatible-host", input: input([noOptional, optionalPeer], [requirement("A"), requirement("P")], {
      ...optionalRoute, capabilities: [{ id: "optional/api", version: "2.0.0" }] }), expected: "A@1.0.0,P@1.0.0", check: exactOptional([
      { owner: "A", capability: "optional/api", status: "bound", provider: { kind: "plugin", id: "P" } },
    ]) },
    { name: "optional-incompatible-peer-never-falls-back-to-host", input: input([noOptional, incompatibleOptionalPeer],
      [requirement("A"), requirement("P")], optionalRoute), expected: "A@1.0.0,P@1.0.0", check: exactOptional([
      { owner: "A", capability: "optional/api", status: "incompatible", provider: { kind: "plugin", id: "P" } },
    ]) },
    { name: "optional-denied-peer-never-falls-back-to-host", input: input([noOptional, optionalPeer], [requirement("A"), requirement("P")], {
      ...optionalRoute, denied: ["optional/api"] }), expected: "A@1.0.0,P@1.0.0", check: exactOptional([
      { owner: "A", capability: "optional/api", status: "denied", provider: { kind: "plugin", id: "P" } },
    ]) },
    { name: "optional-unselected-peer-never-falls-back-or-installs", input: input([noOptional, optionalPeer], [requirement("A")], optionalRoute),
      expected: "A@1.0.0", check: exactOptional([{ owner: "A", capability: "optional/api", status: "absent" }]) },
    { name: "optional-missing-peer-never-falls-back-or-installs", input: input([noOptional], [requirement("A")], optionalRoute),
      expected: "A@1.0.0", check: exactOptional([{ owner: "A", capability: "optional/api", status: "absent" }]) },
    { name: "optional-selected-peer-without-capability-never-falls-back", input: input([noOptional, peer1],
      [requirement("A"), requirement("P")], optionalRoute), expected: "A@1.0.0,P@1.0.0", check: exactOptional([
      { owner: "A", capability: "optional/api", status: "absent" },
    ]) },
    { name: "optional-peer-in-required-closure-is-eligible", input: input([
      release("A", "1.0.0", 44, { requires: [requirement("P")], optional: [requirement("optional/api", "^1")] }), optionalPeer],
    [requirement("A")], optionalRoute), expected: "A@1.0.0,P@1.0.0", check: exactOptional([
      { owner: "A", capability: "optional/api", status: "bound", provider: { kind: "plugin", id: "P" } },
    ]) },
    { name: "optional-without-peer-route-uses-only-host", input: input([noOptional, optionalPeer], [requirement("A"), requirement("P")], {
      capabilities: hostCapability }), expected: "A@1.0.0,P@1.0.0", check: exactOptional([
      { owner: "A", capability: "optional/api", status: "bound", provider: { kind: "host" } },
    ]) },
    { name: "optional-without-route-never-discovers-selected-plugin", input: input([noOptional, optionalPeer],
      [requirement("A"), requirement("P")]), expected: "A@1.0.0,P@1.0.0", check: exactOptional([
      { owner: "A", capability: "optional/api", status: "absent" },
    ]) },
    { name: "optional-plugin-named-Host-is-not-host-authority", input: input([noOptional, namedHost], [requirement("A"), requirement("Host")], {
      capabilities: hostCapability, peerBindings: { "optional/api": ["Host"] } }), expected: "A@1.0.0,Host@1.0.0", check: exactOptional([
      { owner: "A", capability: "optional/api", status: "bound", provider: { kind: "plugin", id: "Host" } },
    ]) },
    { name: "optional-rebinding-needs-allowed-delta", input: optionalUpdate, expected: "refused:change-set-exceeded" },
    { name: "optional-authorized-rebinding-changes-provider", input: { ...optionalUpdate,
      changes: { ...optionalUpdate.changes, rebind: ["optional/api"] } }, expected: "A@1.0.0,P@1.0.0,Q@1.0.0", check: result => {
      exactOptional([{ owner: "A", capability: "optional/api", status: "bound", provider: { kind: "plugin", id: "Q" } }])(result);
      demand(result.status === "planned" && JSON.stringify(result.delta) === '[{"id":"optional/api","action":"rebind"}]', "optional-exact-rebind-delta");
    } },
    { name: "optional-removing-peer-route-needs-allowed-delta", input: { ...optionalUpdate, peerBindings: {} }, expected: "refused:change-set-exceeded" },
    { name: "optional-authorized-route-removal-selects-host", input: { ...optionalUpdate, peerBindings: {},
      changes: { ...optionalUpdate.changes, rebind: ["optional/api"] } }, expected: "A@1.0.0,P@1.0.0,Q@1.0.0", check: result => {
      exactOptional([{ owner: "A", capability: "optional/api", status: "bound", provider: { kind: "host" } }])(result);
      demand(result.status === "planned" && JSON.stringify(result.delta) === '[{"id":"optional/api","action":"rebind"}]', "optional-exact-route-removal-delta");
    } },
    { name: "bundle-only-is-not-functional-edge", input: input([initial, release("B", "1.0.0", 22, { requires: [requirement("A")] })], [],
      { bundles: [{ id: "chosen-set", roots: [requirement("A"), requirement("B")] }] }), expected: "A@1.0.0,B@1.0.0" },
    { name: "owner-point-multirow-array-permutation", input: input([
      release("A", "1.0.0", 60, { requires: [requirement("T")], pointRequirements: [
        { ...pointRequirement(1, "add"), contributionId: "first", owner: { kind: "plugin", publisher: "fixture", id: "T" } },
        { ...pointRequirement(2, "observe"), contributionId: "second", owner: { kind: "plugin", publisher: "fixture", id: "T" } },
      ] }), release("T", "1.0.0", 61, { pointOffers: [
        { point: "public/review", revision: 1, operations: ["add"], dataContract: "public/review-options", dataRevision: 1 },
        { point: "public/review", revision: 2, operations: ["observe"], dataContract: "public/review-options", dataRevision: 1 },
      ] }),
    ], [requirement("A")]), expected: "A@1.0.0,T@1.0.0", check: result => {
      demand(result.status === "planned", "multirow-plan-required");
      if (result.status !== "planned") return;
      demand(result.pointBindings.length === 2, "multirow-exactly-two-bindings");
      const consumer = { publisher: "fixture", id: "A", version: "1.0.0", target: "node", digest: "sha256:" + "0".repeat(62) + "3c" };
      const provider = { publisher: "fixture", id: "T", version: "1.0.0", target: "node", digest: "sha256:" + "0".repeat(62) + "3d" };
      demand(JSON.stringify(result.entries) === JSON.stringify([consumer, provider]), "multirow-exact-selected-releases");
      for (const [id, revision, operation] of [["first", 1, "add"], ["second", 2, "observe"]] as const) {
        const binding = result.pointBindings.find(value => value.requirement.contributionId === id);
        demand(binding !== undefined && binding.status === "bound" && binding.reason === undefined &&
          JSON.stringify(binding.consumer) === JSON.stringify(consumer) && JSON.stringify(binding.provider) === JSON.stringify(provider) &&
          JSON.stringify(binding.requirement) === JSON.stringify({ contributionId: id, owner: { kind: "plugin", publisher: "fixture", id: "T" },
            point: "public/review", revision, operation, dataContract: "public/review-options", dataRevision: 1, optional: false }),
        "multirow-exact-bound-" + id);
      }
    } },
    { name: "extension-point-without-private-import", input: input([release("A", "1.0.0", 23, {
      pointRequirements: [pointRequirement(1, "add")] })], [requirement("A")], {
      points: [{ id: "public/review", revision: 1, operations: ["add"], dataContract: "public/review-options", dataRevision: 1 }] }), expected: "A@1.0.0" },
    { name: "unsupported-point-operation", input: input([release("A", "1.0.0", 24, {
      pointRequirements: [pointRequirement(1, "replace")] })], [requirement("A")], {
      points: [{ id: "public/review", revision: 1, operations: ["add"], dataContract: "public/review-options", dataRevision: 1 }] }), expected: "refused:unsatisfiable" },
    { name: "explicit-point-revisions-coexist", input: mixedPoints, expected: "A@1.0.0,B@1.0.0" },
    { name: "point-revision-cannot-borrow-operation", input: input([release("A", "1.0.0", 38, {
      pointRequirements: [pointRequirement(1, "replace")] })], [requirement("A")], {
      points: pointRevisions }), expected: "refused:unsatisfiable", check: result => demand(result.status === "refused" &&
        result.details.some(value => value === "A@1.0.0:unsupported-extension:public/review"), "exact-point-operation-only") },
    { name: "unsupported-point-revision", input: input([release("A", "1.0.0", 39, {
      pointRequirements: [pointRequirement(3, "add")] })], [requirement("A")], {
      points: pointRevisions }), expected: "refused:unsatisfiable" },
    { name: "duplicate-point-revision-refuses", input: { ...mixedPoints, points: [...pointRevisions,
      { id: "public/review", revision: 1, operations: ["replace"], dataContract: "public/review-options", dataRevision: 1 }] }, expected: "refused:ambiguous-provider", withoutSolver: true },
    { name: "zero-point-revision-refuses", input: { ...mixedPoints,
      points: [{ id: "public/review", revision: 0, operations: ["add"], dataContract: "public/review-options", dataRevision: 1 }] }, expected: "refused:invalid-point-revision", withoutSolver: true },
    { name: "unsafe-point-revision-refuses", input: { ...mixedPoints,
      points: [{ id: "public/review", revision: 9_007_199_254_740_992, operations: ["add"], dataContract: "public/review-options", dataRevision: 1 }] },
      expected: "refused:invalid-point-revision", withoutSolver: true },
    { name: "selected-cycle", input: input([cyclicA, cyclicB], [requirement("A")]), expected: "refused:unsupported-selected-cycle" },
    { name: "preferred-cycle-is-not-global-unsat", input: input([acyclicA, cyclicA, cyclicB], [requirement("A")]), expected: "refused:unsupported-selected-cycle" },
    { name: "lower-acyclic-version-remains-separate-choice", input: input([acyclicA, cyclicA, cyclicB], [requirement("A", "1.0.0")]), expected: "A@1.0.0" },
    { name: "duplicate-provider", input: input([needsPeer1, peer1], [requirement("A"), requirement("P")], {
      peerBindings: { "peer/api": ["P", "P"] } }), expected: "refused:ambiguous-provider" },
    { name: "unsupported-range", input: input([initial], [requirement("A", "workspace:*")]), expected: "refused:unsupported-range" },
    { name: "cooperative-turn-stop", input: { ...diamond, limits: { ...diamond.limits, turns: 0 } }, expected: "refused:budget-exhausted" },
    { name: "turn-budget-outside-wasm-u32", input: { ...diamond, limits: { ...diamond.limits, turns: 4_294_967_296 } }, expected: "refused:invalid-budget" },
    { name: "diagnostic-budget-outside-wasm-usize", input: { ...diamond, limits: { ...diamond.limits, diagnostics: 4_294_967_296 } }, expected: "refused:invalid-budget" },
    { name: "diagnostic-budget", input: { ...diamond, roots: [requirement("A", "2.0.0"), requirement("B")],
      limits: { ...diamond.limits, diagnostics: 0 } }, expected: "refused:budget-exhausted" },
    { name: "candidate-budget", input: { ...diamond, limits: { ...diamond.limits, candidates: 1 } }, expected: "refused:budget-exhausted" },
    { name: "metadata-byte-budget", input: { ...diamond, limits: { ...diamond.limits, bytes: 1 } }, expected: "refused:budget-exhausted" },
    { name: "depth-budget", input: { ...diamond, limits: { ...diamond.limits, depth: 1 } }, expected: "refused:budget-exhausted" },
    { name: "depth-budget-cached-required-suffix", input: { ...reverseChain, limits: { ...reverseChain.limits, depth: 2 } },
      expected: "refused:budget-exhausted", check: result => demand(result.status === "refused" && result.details[0] === "depth", "cached-required-depth") },
    { name: "depth-budget-exact-required-boundary", input: { ...reverseChain, limits: { ...reverseChain.limits, depth: 3 } },
      expected: "A@1.0.0,B@1.0.0,Z@1.0.0" },
    { name: "depth-budget-cached-peer-suffix", input: { ...reversePeer, limits: { ...reversePeer.limits, depth: 1 } },
      expected: "refused:budget-exhausted", check: result => demand(result.status === "refused" && result.details[0] === "depth", "cached-peer-depth") },
    { name: "prerelease-not-admitted-by-star", input: input([pr1, pr2], [requirement("A")]), expected: "refused:unsatisfiable" },
    { name: "prerelease-explicit-tuple", input: input([pr1, pr2], [requirement("A", ">=1.2.3-beta.1 <2.0.0")]), expected: "A@1.2.3-beta.1" },
    { name: "prerelease-exact", input: input([pr1, pr2, stable], [requirement("A", "1.2.3-beta.1")]), expected: "A@1.2.3-beta.1" },
    { name: "prerelease-stable-precedence", input: input([pr1, pr2, stable], [requirement("A", "^1.2.3-beta.1")]), expected: "A@1.2.3" },
    { name: "build-metadata-equal-precedence-refuses", input: input([release("A", "1.0.0+one", 25), release("A", "1.0.0+two", 26)], [requirement("A")]),
      expected: "refused:duplicate-precedence" },
    { name: "target-node-variant", input: input([initial, release("A", "1.0.0", 27, { target: "chromium" })], [requirement("A")]), expected: "A@1.0.0",
      check: result => demand(result.status === "planned" && result.entries[0]?.digest === initial.digest, "exact-node-variant") },
    { name: "target-chromium-variant", input: input([initial, release("A", "1.0.0", 27, { target: "chromium" })], [requirement("A")], { target: "chromium" }),
      expected: "A@1.0.0", check: result => demand(result.status === "planned" && result.entries[0]?.digest !== initial.digest, "exact-chromium-variant") },
    { name: "same-coordinate-conflicting-digest", input: input([initial, release("A", "1.0.0", 28)], [requirement("A")]), expected: "refused:duplicate-precedence" },
    { name: "unchanged-root-and-outside-pin", input: input([a1, a2, d1, d2, z], [requirement("A", "2.0.0"), requirement("Z")], {
      prior, changes: { add: [], replace: ["A"], remove: [] } }), expected: "refused:unsatisfiable" },
    { name: "unchanged-root-still-constrains-allowed-D", input: input([a1, a2, d1, d2, z], [requirement("A", "2.0.0"), requirement("Z")], {
      prior, changes: { add: [], replace: ["A", "D"], remove: [] } }), expected: "refused:unsatisfiable" },
    { name: "compatible-update-preserves-exact-prior", input: input([a1, d1, z, release("A", "1.1.0", 29, { requires: [requirement("D", "^1")] })],
      [requirement("A", "1.1.0"), requirement("Z")], { prior, changes: { add: [], replace: ["A"], remove: [] } }), expected: "A@1.1.0,D@1.0.0,Z@1.0.0",
      check: result => demand(result.status === "planned" && result.entries.find(value => value.id === "D")?.digest === d1.digest
        && result.delta.length === 1 && result.delta[0]?.id === "A", "exact-allowed-update") },
    { name: "new-transitive-addition-needs-allowed-delta", input: addition, expected: "refused:change-set-exceeded" },
    { name: "explicitly-authorized-transitive-addition", input: { ...addition, changes: { add: ["D"], replace: ["A"], remove: [] } }, expected: "A@2.0.0,D@2.0.0" },
    { name: "orphan-removal-is-visible-delta", input: input([release("A", "2.0.0", 30), d1], [requirement("A")], {
      prior: { policy: acceptedPolicy, target: "node", scope: "host/fixture", pointBindings: [], entries: [a1, d1].map(entry) }, changes: { add: [], replace: ["A"], remove: [] } }), expected: "refused:change-set-exceeded" },
    { name: "explicit-window-unsat", input: input([a2, d2, b], [requirement("A"), requirement("B")], { window: "only-A2-and-D2" }), expected: "refused:unsatisfiable" },
    { name: "incomplete-page", input: { ...diamond, complete: false }, expected: "refused:input-incomplete" },
    { name: "undeclared-missing-dependency", input: input([a1], [requirement("A")]), expected: "refused:input-incomplete" },
    { name: "declared-empty-dependency-window", input: input([a1], [requirement("A")], { plugins: ["A", "D"] }), expected: "refused:unsatisfiable" },
    { name: "missing-captured-metadata", input: { ...diamond, manifests: {} }, expected: "refused:input-incomplete" },
    { name: "captured-metadata-mismatch", input: { ...diamond, manifests: { ...diamond.manifests, [a1.digest]: releaseManifest(a2) } }, expected: "refused:artifact-metadata-mismatch" },
    { name: "dependency-only-metadata-tamper", input: { ...diamond, manifests: { ...diamond.manifests, [a1.digest]:
      '{"publisher":"fixture","id":"A","version":"1.0.0","target":"node","requires":[{"id":"D","range":"^2"}],"host":[],"peers":[],"optional":[],"provides":[],"pointOffers":[],"pointRequirements":[],"permissions":[]}' } },
    expected: "refused:artifact-metadata-mismatch" },
    { name: "closed-manifest-rejects-extra-key", input: { ...diamond, manifests: { ...diamond.manifests, [a1.digest]:
      releaseManifest(a1).replace('"publisher":', '"unexpected":true,"publisher":') } }, expected: "refused:invalid-release-manifest" },
    { name: "manifest-rejects-wrong-array-shape", input: { ...diamond, manifests: { ...diamond.manifests, [a1.digest]:
      releaseManifest(a1).replace('"host":[]', '"host":"untyped"') } }, expected: "refused:invalid-release-manifest" },
    { name: "manifest-bounded-encoded-bytes", input: { ...diamond, manifests: { ...diamond.manifests, [a1.digest]:
      " ".repeat(65_537) + releaseManifest(a1) } }, expected: "refused:budget-exhausted" },
    { name: "manifest-insignificant-whitespace", input: { ...diamond, manifests: { ...diamond.manifests, [a1.digest]:
      "\n " + releaseManifest(a1) + " \n" } }, expected: "A@1.0.0,B@1.0.0,D@1.0.0" },
    { name: "metadata-object-key-order", input: { ...diamond,
      roots: diamond.roots.map(value => ({ range: value.range, id: value.id })),
      releases: diamond.releases.map(value => ({ ...value, requires: value.requires.map(required => ({ range: required.range, id: required.id })) })) },
      expected: "A@1.0.0,B@1.0.0,D@1.0.0" },
    { name: "stale-host-revision", input: { ...diamond, hostRevision: "revision/2" }, expected: "refused:stale-host-revision" },
    { name: "permission-request-is-not-inherited", input: input([permissioned, d1], [requirement("A")]), expected: "A@1.0.0,D@1.0.0",
      check: result => demand(result.status === "planned" && !result.canonical.includes("document/read") && !result.canonical.includes('"grants"'), "no-transitive-grants") },
  ];
}

export function runCorpus(engine: ObservedPlanner, plan: ArtifactPlanner["plan"]) {
  const rows: { readonly name: string; readonly outcome: string; readonly engineCalls: number; readonly turns: number }[] = [];
  for (const scenario of scenarios()) {
    const before = engine.calls();
    const result = plan(scenario.input);
    demand(versions(result) === scenario.expected, scenario.name + ": expected " + scenario.expected + ", got " + versions(result));
    scenario.check?.(result);
    const permuted: PlannerInput = { ...scenario.input, plugins: [...scenario.input.plugins].reverse(), roots: [...scenario.input.roots].reverse(),
      points: [...scenario.input.points].reverse().map(point => ({ ...point, operations: [...point.operations].reverse() })),
      capabilities: [...scenario.input.capabilities].reverse(),
      peerBindings: Object.fromEntries(Object.entries(scenario.input.peerBindings).reverse()),
      releases: [...scenario.input.releases].reverse().map(value => ({ ...value, requires: [...value.requires].reverse(),
        peers: [...value.peers].reverse(), optional: [...value.optional].reverse(), provides: [...value.provides].reverse(),
        pointOffers: [...value.pointOffers].reverse().map(offer => ({ ...offer, operations: [...offer.operations].reverse() })),
        pointRequirements: [...value.pointRequirements].reverse() })) };
    const repeated = plan(permuted);
    demand(result.status === repeated.status && (result.status === "planned" && repeated.status === "planned" ? result.canonical === repeated.canonical
      : result.status === "refused" && repeated.status === "refused" && result.reason === repeated.reason
        && JSON.stringify(result.details) === JSON.stringify(repeated.details)), scenario.name + ": deterministic lock/refusal");
    if (scenario.withoutSolver === true) demand(engine.calls() === before, scenario.name + ": refusal before native solver");
    rows.push({ name: scenario.name, outcome: versions(result), engineCalls: engine.calls() - before, turns: result.turns });
  }
  const unchanged = scenarios().find(value => value.name === "direct-and-transitive");
  if (unchanged === undefined) { throw new Error("missing-lock-stability-case"); }
  const planned = plan(unchanged.input);
  demand(planned.status === "planned", "lock-created-before-catalog-changed");
  if (planned.status === "planned") {
    const original = planned.canonical;
    const decoded: unknown = JSON.parse(original);
    demand(typeof decoded === "object" && decoded !== null && "policy" in decoded && typeof decoded.policy === "object"
      && decoded.policy !== null && "id" in decoded.policy && decoded.policy.id === "extension.artifact-planning/v3"
      && "adapter" in decoded.policy && decoded.policy.adapter === "extension-artifact-planner-v3", "canonical-lock-policy-identity");
    const laterCatalog = plan({ ...unchanged.input, snapshot: "catalog/changed", releases: [] });
    demand(planned.canonical === original && laterCatalog.status === "refused", "catalog-does-not-mutate-lock");
    const calls = engine.calls();
    const offlineDigests = planned.entries.map(value => value.digest);
    demand(offlineDigests.length === 2 && engine.calls() === calls, "locked-consumer-no-resolve");
    let frozen = false;
    try { Object.defineProperty(planned.entries[0], "digest", { value: "mutated" }); } catch { frozen = true; }
    demand(frozen, "immutable-lock-entry");
    rows.push({ name: "frozen-lock-offline-consumption", outcome: "same-exact-digests", engineCalls: 0, turns: 0 });
  }
  return rows;
}

export function benchmarkInput(count: 10 | 100 | 1000): PlannerInput {
  const releases = Array.from({ length: count }, (_, index) => release("P" + String(index % 10).padStart(2, "0"),
    String(Math.floor(index / 10) + 1) + ".0.0", 100 + index));
  return input(releases, Array.from({ length: 10 }, (_, index) => requirement("P" + String(index).padStart(2, "0"))));
}

/** Finite conflict-heavy engine input: more explicitly selected providers than usable versions. */
export function conflictInput(pigeons: number, holes: number): PlannerInput {
  const names = Array.from({ length: pigeons }, (_, index) => "P" + String(index).padStart(2, "0"));
  const releases = names.flatMap((name, index) => Array.from({ length: holes }, (_, color) => release(name, String(color + 1) + ".0.0",
    10_000 + index * holes + color, { requires: names.filter(value => value !== name).map(value => requirement(value,
      "<" + String(color + 1) + ".0.0 || >" + String(color + 1) + ".0.0")) })));
  const request = input(releases, names.map(name => requirement(name)));
  return { ...request, limits: { ...request.limits, turns: 1_000_000, diagnostics: 2_048 } };
}

/** Multiple explicit roots, one shared requirement, exact unchanged coordinates.
 * Synthetic manifest facts, not signed-catalog or native plugin scale evidence.
 */
export function measureMultiRoot(engine: ObservedPlanner, plan: ArtifactPlanner["plan"]) {
  const rows = [];
  for (const count of [10, 50, 100] as const) {
    const shared = release("Shared", "1.0.0", 20_001);
    const incompatible = release("Shared", "2.0.0", 20_002);
    const roots = Array.from({ length: count }, (_, index) =>
      release("Root" + String(index).padStart(3, "0"), "1.0.0", 21_000 + index,
        { requires: [requirement("Shared", "^1")] }));
    const original = roots[0]!;
    const replacement = release(original.id, "2.0.0", 20_003, { requires: [requirement("Shared", "^1")] });
    const conflicting = release(original.id, "3.0.0", 20_004, { requires: [requirement("Shared", "^2")] });
    const inventory = [...roots, shared, incompatible, replacement, conflicting];
    const initial = input(inventory, roots.map(value => requirement(value.id, "=1.0.0")), {
      limits: { bytes: 65_536, candidates: 128, packages: 128, edges: 512, depth: 8, turns: 20_000, diagnostics: 256 },
    });
    const priorEntries = [...roots, shared].map(entry);
    const prior = { policy: acceptedPolicy, target: initial.target, scope: initial.scope, pointBindings: [], entries: priorEntries };
    const changes = { add: [], replace: [original.id], remove: [] };
    const updated = { ...initial, prior, changes, roots: roots.map(value =>
      requirement(value.id, value.id === original.id ? "=2.0.0" : "=1.0.0")) };
    const conflict = { ...updated, roots: roots.map(value =>
      requirement(value.id, value.id === original.id ? "=3.0.0" : "=1.0.0")) };
    const before = engine.calls();
    const samples: object[] = [];
    const expectedEntries = (values: readonly Release[]) =>
      values.map(entry).sort((a, b) => a.id.localeCompare(b.id));
    for (const [name, request, expected] of [
      ["initial", initial, expectedEntries([...roots, shared])],
      ["replace-one", updated, expectedEntries([replacement, ...roots.slice(1), shared])],
      ["incompatible-shared-version", conflict, undefined],
    ] as const) {
      const bytes = new TextEncoder().encode(JSON.stringify(request)).byteLength;
      const durations: number[] = [];
      const turns: number[] = [];
      const beforeCase = engine.calls();
      let canonical: string | undefined;
      let outcome = "";
      for (let repetition = 0; repetition < 5; repetition += 1) {
        const permuted = repetition % 2 === 0 ? request : {
          ...request, roots: [...request.roots].reverse(), plugins: [...request.plugins].reverse(),
          releases: [...request.releases].reverse(),
        };
        const start = performance.now();
        const result = plan(permuted);
        durations.push(performance.now() - start);
        turns.push(result.turns);
        if (bytes > request.limits.bytes) {
          demand(result.status === "refused" && result.reason === "budget-exhausted" &&
            result.details.includes("bytes"), "multi-root-byte-budget");
          outcome = "refused:budget-exhausted";
          continue;
        }
        if (expected === undefined) {
          demand(result.status === "refused" && result.reason === "unsatisfiable", "multi-root-conflicting-shared-version");
          outcome = "refused:unsatisfiable";
          continue;
        }
        if (result.status !== "planned") throw new Error("multi-root-plan-refused:" + result.reason);
        demand(JSON.stringify([...result.entries].sort((a, b) => a.id.localeCompare(b.id))) === JSON.stringify(expected),
          "multi-root-exact-entries");
        if (name === "replace-one") {
          demand(result.delta.length === 1 && result.delta[0]?.id === original.id &&
            result.delta[0]?.action === "replace", "multi-root-single-authorized-replacement");
        }
        if (canonical === undefined) canonical = result.canonical;
        else demand(canonical === result.canonical, "multi-root-permutation-changed-lock");
        outcome = "planned";
      }
      if (bytes > request.limits.bytes) demand(engine.calls() === beforeCase, "multi-root-budget-must-precede-wasm");
      else demand(engine.calls() > beforeCase, "multi-root-must-use-actual-wasm");
      if (count === 10 || count === 50) demand(bytes <= request.limits.bytes, "multi-root-expected-bounded-fixture");
      const ordered = [...durations].sort((a, b) => a - b);
      samples.push({ name, bytes, outcome, repetitions: durations.length, durationsMs: durations, medianMs: ordered[2],
        p95Ms: ordered[4], turns, engineCalls: engine.calls() - beforeCase, wasmMemoryBytes: engine.memoryBytes() });
    }
    rows.push({ roots: count, candidates: inventory.length, sharedRequirements: count, samples,
      engineCalls: engine.calls() - before });
  }
  return { profile: "synthetic-multi-root-selection-v1", byteLimit: 65_536, candidateLimit: 128, rows };
}
