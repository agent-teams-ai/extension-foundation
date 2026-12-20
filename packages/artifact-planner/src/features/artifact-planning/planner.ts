import { isContributionOperation, type ContributionOperation } from "@extension-foundation/core";
import { compare, satisfies, valid, validRange } from "semver";
import { record, type Engine, type EngineDiagnostic, type EngineInput, type RankRequirement } from "./engine.ts";
import type { Capability, PointOffer, PointRequirement, PointBinding, LockEntry, OptionalBinding, PlannerInput, PlanResult, Release, Requirement } from "./model.ts";

export const artifactPlannerPolicy = "extension.artifact-planning/v3";
const policy = Object.freeze({ id: artifactPlannerPolicy, engine: "pubgrub/65355b4a1192c5a0fadb81f301e6dea713ae78d8", semver: "7.8.5", adapter: "extension-artifact-planner-v3" });
const lexical = (a: string, b: string) => a < b ? -1 : a > b ? 1 : 0;
const sorted = <T>(values: readonly T[]): T[] => [...values].sort((a, b) => lexical(JSON.stringify(a), JSON.stringify(b)));
const requirements = (values: readonly Requirement[]): readonly Requirement[] => sorted(values.map(value => ({ id: value.id, range: value.range })));
class Refusal extends Error {
  readonly reason: string;
  readonly details: readonly string[];
  constructor(reason: string, details: readonly string[] = []) { super(reason); this.reason = reason; this.details = details; }
}
const refuse = (reason: string, ...details: string[]): never => { throw new Refusal(reason, details); };
const demand = (condition: boolean, reason: string, ...details: string[]) => { if (!condition) { refuse(reason, ...details); } };
const matches = (version: string, range: string): boolean => satisfies(version, range);

/** The captured metadata comparison is exact; authenticity remains the verifier owner's obligation. */
export function releaseManifest(release: Release): string {
  return JSON.stringify({ publisher: release.publisher, id: release.id, version: release.version, target: release.target,
    requires: requirements(release.requires), host: requirements(release.host), peers: requirements(release.peers), optional: requirements(release.optional),
    provides: sorted(release.provides.map(value => ({ id: value.id, version: value.version }))),
    pointOffers: sorted(release.pointOffers.map(value => ({ point: value.point, revision: value.revision, operations: sorted(value.operations), dataContract: value.dataContract, dataRevision: value.dataRevision }))),
    pointRequirements: sorted(release.pointRequirements.map(value => ({ contributionId: value.contributionId, owner: value.owner.kind === "host" ? { kind: "host" } : { kind: "plugin", publisher: value.owner.publisher, id: value.owner.id }, point: value.point, revision: value.revision, operation: value.operation, dataContract: value.dataContract, dataRevision: value.dataRevision, optional: value.optional }))), permissions: sorted(release.permissions) });
}

/** Closed, bounded data parser. The digest is supplied by the verified artifact owner, never the JSON. */
export function readReleaseManifest(encoded: string, digest: string): Release {
  demand(new TextEncoder().encode(encoded).byteLength <= 65_536, "budget-exhausted", "release-manifest-bytes");
  const object = (value: unknown, keys: readonly string[]): Record<string, unknown> => {
    const row = record(value);
    demand(Object.keys(row).length === keys.length && keys.every(key => Object.hasOwn(row, key)), "invalid-release-manifest"); return row;
  };
  const text = (value: unknown): string => {
    if (typeof value !== "string" || value.length === 0 || value.length > 256) { return refuse("invalid-release-manifest"); } return value;
  };
  const array = <T>(value: unknown, decode: (value: unknown) => T): readonly T[] => {
    if (!Array.isArray(value) || value.length > 256) { return refuse("invalid-release-manifest"); } return Object.freeze(value.map(decode));
  };
  const operation = (value: unknown): ContributionOperation => {
    if (!isContributionOperation(value)) return refuse("invalid-release-manifest");
    return value;
  };
  const requirement = (value: unknown): Requirement => {
    const row = object(value, ["id", "range"]); const required = text(row.range); range(required);
    return Object.freeze({ id: text(row.id), range: required });
  };
  const revision = (value: unknown): number => {
    if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 1) return refuse("invalid-release-manifest");
    return value;
  };
  try {
    const decoded: unknown = JSON.parse(encoded);
    const row = object(decoded, ["publisher", "id", "version", "target", "requires", "host", "peers", "optional", "provides", "pointOffers", "pointRequirements", "permissions"]);
    const version = text(row.version);
    demand(valid(version) !== null && /^sha256:[0-9a-f]{64}$/u.test(digest), "invalid-release-manifest");
    return Object.freeze({ publisher: text(row.publisher), id: text(row.id), version, target: text(row.target), digest,
      requires: array(row.requires, requirement), host: array(row.host, requirement), peers: array(row.peers, requirement), optional: array(row.optional, requirement),
      provides: array(row.provides, value => {
        const capability = object(value, ["id", "version"]); const revision = text(capability.version);
        demand(valid(revision) !== null, "invalid-release-manifest"); return Object.freeze({ id: text(capability.id), version: revision });
      }),
      pointOffers: array(row.pointOffers, value => {
        const offer = object(value, ["point", "revision", "operations", "dataContract", "dataRevision"]);
        return Object.freeze({ point: text(offer.point), revision: revision(offer.revision), operations: array(offer.operations, operation),
          dataContract: text(offer.dataContract), dataRevision: revision(offer.dataRevision) });
      }),
      pointRequirements: array(row.pointRequirements, value => {
        const requirement = object(value, ["contributionId", "owner", "point", "revision", "operation", "dataContract", "dataRevision", "optional"]);
        const rawOwner = record(requirement.owner);
        const owner = rawOwner.kind === "host" ? object(rawOwner, ["kind"]) : object(rawOwner, ["kind", "publisher", "id"]);
        demand(owner.kind === "host" || owner.kind === "plugin", "invalid-release-manifest");
        demand(typeof requirement.optional === "boolean", "invalid-release-manifest");
        return Object.freeze({ contributionId: text(requirement.contributionId), owner: owner.kind === "host" ? Object.freeze({ kind: "host" as const }) :
          Object.freeze({ kind: "plugin" as const, publisher: text(owner.publisher), id: text(owner.id) }),
          point: text(requirement.point), revision: revision(requirement.revision), operation: operation(requirement.operation),
          dataContract: text(requirement.dataContract), dataRevision: revision(requirement.dataRevision), optional: requirement.optional === true });
      }), permissions: array(row.permissions, text) });
  } catch (cause) { if (cause instanceof Refusal) { throw cause; } return refuse("invalid-release-manifest"); }
}
function range(value: string): void {
  demand(value.length <= 128 && validRange(value) !== null, "unsupported-range", value);
}
const lockKey = (value: LockEntry): readonly string[] => [value.publisher, value.id, value.version, value.target, value.digest];
const pointRequirementKey = (value: PointRequirement): string => JSON.stringify([
  value.owner.kind === "host" ? ["host"] : ["plugin", value.owner.publisher, value.owner.id],
  value.contributionId, value.point, value.revision, value.operation, value.dataContract, value.dataRevision, value.optional,
]);
const pointBindingKey = (value: PointBinding): string => JSON.stringify([
  [value.consumer.publisher, value.consumer.id], pointRequirementKey(value.requirement), value.status,
]);
function validatePriorBindings(input: PlannerInput): void {
  const prior = input.prior;
  if (prior === undefined) return;
  const invalid = () => refuse("invalid-prior-point-bindings");
  try {
    if (!Array.isArray(prior.pointBindings)) return invalid();
    const entryKey = (value: LockEntry): string => {
      const row = record(value);
      if (Object.keys(row).length !== 5 || typeof row.publisher !== "string" || typeof row.id !== "string" ||
          typeof row.version !== "string" || typeof row.target !== "string" || typeof row.digest !== "string") return invalid();
      if (!value.publisher || !value.id || valid(value.version) === null || value.target !== prior.target || !/^sha256:[0-9a-f]{64}$/u.test(value.digest)) return invalid();
      return JSON.stringify([value.publisher, value.id, value.version, value.target, value.digest]);
    };
    const entries = new Map(prior.entries.map(value => [value.id, entryKey(value)]));
    const contributions = new Set<string>();
    for (const binding of prior.pointBindings) {
      const row = record(binding);
      const keys = ["consumer", "requirement", "status", ...(binding.provider === undefined ? [] : ["provider"]), ...(binding.reason === undefined ? [] : ["reason"]), ...(binding.hostRevision === undefined ? [] : ["hostRevision"])];
      if (Object.keys(row).length !== keys.length || !keys.every(key => Object.hasOwn(row, key))) return invalid();
      if (entryKey(binding.consumer) !== entries.get(binding.consumer.id)) return invalid();
      // Reuse the closed requirement decoder rather than accepting a second stored schema.
      const requirement = readReleaseManifest(JSON.stringify({ publisher: "prior", id: "prior", version: "1.0.0", target: prior.target,
        requires: [], host: [], peers: [], optional: [], provides: [], pointOffers: [], pointRequirements: [binding.requirement], permissions: [] }), `sha256:${"0".repeat(64)}`).pointRequirements.at(0);
      if (requirement === undefined || !["bound", "absent"].includes(binding.status)) return invalid();
      const identity = JSON.stringify([binding.consumer.id, requirement.contributionId]);
      if (contributions.has(identity)) return invalid();
      contributions.add(identity);
      if (binding.status === "absent" && (!requirement.optional || !["owner-absent", "point-absent", "binding-absent"].includes(binding.reason ?? ""))) return invalid();
      if (binding.status === "bound" && binding.reason !== undefined) return invalid();
      if (binding.provider !== undefined && entryKey(binding.provider) !== entries.get(binding.provider.id)) return invalid();
      if (requirement.owner.kind === "host") {
        if (binding.provider !== undefined || typeof binding.hostRevision !== "string" || binding.hostRevision.length === 0 || binding.reason === "owner-absent") return invalid();
        if (binding.hostRevision === input.hostRevision) {
          const outcome = pointOutcome(input.points.map(value => ({ ...value, point: value.id })), requirement, true);
          if (binding.status === "bound" ? outcome !== undefined : outcome !== binding.reason) return invalid();
        }
      } else if (binding.hostRevision !== undefined) return invalid();
      if (requirement.owner.kind === "plugin" && (binding.status === "bound" || binding.reason !== "owner-absent") && (binding.provider === undefined || binding.provider.id !== requirement.owner.id || binding.provider.publisher !== requirement.owner.publisher)) return invalid();
      if (requirement.owner.kind === "plugin" && binding.reason === "owner-absent" && (binding.provider !== undefined || entries.has(requirement.owner.id))) return invalid();
      if (binding.provider !== undefined && requirement.owner.kind === "plugin" && (binding.provider.id !== requirement.owner.id || binding.provider.publisher !== requirement.owner.publisher)) return invalid();
      if (binding.provider !== undefined) {
        const provider = input.releases.find(value => JSON.stringify(lockKey(value)) === entries.get(binding.provider!.id));
        if (provider !== undefined) {
          const outcome = pointOutcome(provider.pointOffers, requirement, true);
          if ((binding.status === "bound" ? outcome !== undefined : outcome !== binding.reason)) return invalid();
        }
      }
    }
    for (const entry of prior.entries) {
      const release = input.releases.find(value => JSON.stringify([value.publisher, value.id, value.version, value.target, value.digest]) === entries.get(entry.id));
      if (release === undefined) continue; // Historical manifests may be outside the new finite window.
      const expected = sorted(release.pointRequirements.map(pointRequirementKey));
      const actual = sorted(prior.pointBindings.filter(value => value.consumer.id === entry.id).map(value => pointRequirementKey(value.requirement)));
      if (JSON.stringify(expected) !== JSON.stringify(actual)) return invalid();
    }
  } catch { return invalid(); }
}
function captured(input: PlannerInput): readonly Release[] {
  demand(input.policy === artifactPlannerPolicy, "unsupported-policy", "input");
  demand(input.prior === undefined || (input.prior !== null && typeof input.prior === "object" && !Array.isArray(input.prior)), "invalid-prior-point-bindings");
  demand(input.prior === undefined || input.prior.policy === artifactPlannerPolicy, "unsupported-policy", "prior");
  demand(input.complete, "input-incomplete", input.snapshot);
  demand(input.expectedRevision === input.hostRevision, "stale-host-revision", input.expectedRevision, input.hostRevision);
  demand(input.snapshot.length > 0 && input.window.length > 0 && input.scope.length > 0 && input.target.length > 0 && input.hostRevision.length > 0, "invalid-input-identity");
  for (const [name, limit] of Object.entries(input.limits)) { demand(Number.isSafeInteger(limit) && limit >= 0, "invalid-budget", name); }
  for (const [field, limit] of [["turns", input.limits.turns], ["diagnostics", input.limits.diagnostics]] as const) {
    demand(limit <= 0xffff_ffff, "invalid-budget", field);
  }
  demand(new TextEncoder().encode(JSON.stringify(input)).byteLength <= input.limits.bytes, "budget-exhausted", "bytes");
  demand(input.releases.length <= input.limits.candidates && input.plugins.length <= input.limits.packages, "budget-exhausted", "universe");
  demand(new Set(input.plugins).size === input.plugins.length && !input.plugins.includes("@root"), "duplicate-plugin-identity");
  demand(new Set(input.capabilities.map(value => value.id)).size === input.capabilities.length, "ambiguous-provider", "Host capability");
  for (const point of sorted(input.points)) {
    demand(Array.isArray(point.operations) && point.operations.length <= 256 &&
      point.operations.every(isContributionOperation), "invalid-point-operations", point.id);
    demand(new Set(point.operations).size === point.operations.length, "ambiguous-provider", point.id, "operation");
    demand(Number.isSafeInteger(point.dataRevision) && point.dataRevision > 0 && typeof point.dataContract === "string" && point.dataContract.length > 0, "invalid-point-data-contract", point.id);
    demand(Number.isSafeInteger(point.revision) && point.revision > 0, "invalid-point-revision", point.id);
  }
  demand(new Set(input.points.map(value => JSON.stringify([value.id, value.revision, value.dataContract, value.dataRevision]))).size === input.points.length,
    "ambiguous-provider", "extension point");
  for (const [capability, providers] of Object.entries(input.peerBindings).sort(([a], [b]) => lexical(a, b))) {
    demand(providers.length === 1, "ambiguous-provider", capability);
  }
  for (const item of sorted(input.capabilities)) { demand(valid(item.version) !== null, "invalid-capability-version", item.id); }
  const manifests = new Map(Object.entries(input.manifests));
  let edges = 0;
  validatePriorBindings(input);
  const publishers = new Map<string, string>();
  const ordered = [...input.releases].sort((a, b) => lexical(a.id, b.id) || lexical(a.version, b.version) || lexical(a.target, b.target) || lexical(a.digest, b.digest));
  for (const release of ordered) {
    const publisher = publishers.get(release.id);
    demand(publisher === undefined || publisher === release.publisher, "ambiguous-publisher", release.id);
    publishers.set(release.id, release.publisher);
    const previous = input.prior?.entries.find(value => value.id === release.id);
    demand(previous === undefined || previous.publisher === release.publisher, "publisher-change-forbidden", release.id);
    demand(input.plugins.includes(release.id), "input-incomplete", release.id);
    demand(release.id.length > 0 && release.id.length <= 128 && release.publisher.length > 0, "invalid-release-identity");
    demand(valid(release.version) !== null && /^sha256:[0-9a-f]{64}$/u.test(release.digest), "invalid-release-identity", release.id);
    const manifest = manifests.get(release.digest);
    demand(manifest !== undefined, "input-incomplete", release.digest);
    if (manifest === undefined) { return refuse("input-incomplete", release.digest); }
    demand(releaseManifest(readReleaseManifest(manifest, release.digest)) === releaseManifest(release), "artifact-metadata-mismatch", release.id, release.version, release.digest);
    for (const requirement of sorted([...release.requires, ...release.host, ...release.peers, ...release.optional])) { range(requirement.range); }
    for (const requirement of sorted(release.requires)) { demand(input.plugins.includes(requirement.id), "input-incomplete", requirement.id); }
    for (const capability of release.provides) { demand(valid(capability.version) !== null, "invalid-capability-version", capability.id); }
    demand(new Set(release.provides.map(value => value.id)).size === release.provides.length, "ambiguous-provider", release.id);
    demand(new Set(release.pointRequirements.map(value => value.contributionId)).size === release.pointRequirements.length, "duplicate-contribution-id", release.id);
    const owners = new Map<string, string>();
    for (const requirement of release.pointRequirements) {
      const coordinate = JSON.stringify([requirement.point, requirement.revision]);
      const owner = JSON.stringify(requirement.owner.kind === "host" ? ["host"] : ["plugin", requirement.owner.publisher, requirement.owner.id]);
      demand(!owners.has(coordinate) || owners.get(coordinate) === owner, "ambiguous-point-owner", release.id, requirement.point);
      owners.set(coordinate, owner);
      if (!requirement.optional && requirement.owner.kind === "plugin") demand(release.requires.filter(value => requirement.owner.kind === "plugin" && value.id === requirement.owner.id).length === 1,
        "missing-owner-range", release.id, requirement.owner.id);
    }
    for (const offer of release.pointOffers) demand(new Set(offer.operations).size === offer.operations.length, "ambiguous-provider", release.id, "operation");
    demand(new Set(release.pointOffers.map(value => JSON.stringify([value.point, value.revision, value.dataContract, value.dataRevision]))).size === release.pointOffers.length,
      "ambiguous-provider", release.id, "point offer");
    edges += release.requires.length + release.peers.length + release.pointRequirements.length;
  }
  demand(edges <= input.limits.edges, "budget-exhausted", "edges");
  const selected = [...input.releases].filter(value => value.target === input.target)
    .sort((a, b) => lexical(a.id, b.id) || compare(a.version, b.version) || lexical(a.version, b.version) || lexical(a.digest, b.digest));
  for (let index = 1; index < selected.length; index += 1) {
    const previous = selected.at(index - 1); const value = selected.at(index);
    if (previous !== undefined && value !== undefined && previous.id === value.id && compare(previous.version, value.version) === 0) {
      refuse("duplicate-precedence", value.id, previous.version, value.version);
    }
  }
  if (input.prior !== undefined) {
    demand(input.prior.target === input.target && input.prior.scope === input.scope, "prior-coordinate-mismatch");
    demand(new Set(input.prior.entries.map(value => value.id)).size === input.prior.entries.length, "duplicate-prior-identity");
  }
  return selected;
}

function supports(offer: PointOffer, requirement: PointRequirement): boolean {
  return offer.point === requirement.point && offer.revision === requirement.revision && offer.operations.includes(requirement.operation)
    && offer.dataContract === requirement.dataContract && offer.dataRevision === requirement.dataRevision;
}
function pointOutcome(offers: readonly PointOffer[], requirement: PointRequirement, present: boolean): PointBinding["reason"] | "forbidden-operation" | undefined {
  if (!present) return "owner-absent";
  const points = offers.filter(value => value.point === requirement.point && value.revision === requirement.revision);
  if (points.length === 0) return "point-absent";
  if (!points.some(value => value.operations.includes(requirement.operation))) return "forbidden-operation";
  if (points.some(value => supports(value, requirement))) return undefined;
  // Core distinguishes an unsupported revision on this operation from a contract ID owned only by another operation.
  if (points.some(value => value.operations.includes(requirement.operation) && value.dataContract === requirement.dataContract)) return "binding-absent";
  if (points.some(value => value.dataContract === requirement.dataContract)) return "forbidden-operation";
  return "binding-absent";
}
function eligibility(release: Release, input: PlannerInput, explicit: ReadonlySet<string>,
  peers: ReadonlyMap<string, readonly string[]>): string | undefined {
  for (const requirement of release.host) {
    const capability = input.capabilities.find(value => value.id === requirement.id);
    if (capability === undefined || !matches(capability.version, requirement.range)) { return "host-incompatible:" + requirement.id; }
  }
  for (const requirement of release.peers) {
    const provider = peers.get(requirement.id)?.at(0);
    if (provider === undefined || !explicit.has(provider)) { return "missing-peer:" + requirement.id; }
  }
  for (const requirement of release.pointRequirements.filter(value => value.owner.kind === "host")) {
    const points = input.points.filter(value => value.id === requirement.point && value.revision === requirement.revision);
    const outcome = pointOutcome(points.map(point => ({ ...point, point: point.id })), requirement, true);
    if (outcome !== undefined && (!requirement.optional || outcome === "forbidden-operation")) return "unsupported-extension:" + requirement.point;
  }
  const old = input.prior?.entries.find(value => value.id === release.id);
  if (old !== undefined && !input.changes.replace.includes(release.id)
    && (old.digest !== release.digest || old.version !== release.version || old.publisher !== release.publisher)) { return "outside-allowed-replacement"; }
  return undefined;
}

interface Normalized { readonly input: EngineInput; readonly candidates: ReadonlyMap<string, readonly Release[]>;
  readonly roots: readonly Requirement[]; readonly excluded: readonly string[]; readonly peers: ReadonlyMap<string, readonly string[]> }
function normalize(input: PlannerInput): Normalized {
  const releases = captured(input);
  const roots = requirements([...input.roots, ...input.bundles.flatMap(bundle => bundle.roots)]);
  const peers = new Map(Object.entries(input.peerBindings));
  for (const root of roots) { range(root.range); demand(input.plugins.includes(root.id), "input-incomplete", root.id); }
  // A prior transitive lock entry alone does not establish an explicitly selected peer installation.
  const explicit = new Set(roots.map(value => value.id));
  const excluded: string[] = [];
  const candidates = new Map<string, readonly Release[]>();
  for (const id of [...input.plugins].sort(lexical)) {
    candidates.set(id, releases.filter(release => {
      if (release.id !== id) { return false; }
      const reason = eligibility(release, input, explicit, peers);
      if (reason !== undefined) { excluded.push(id + "@" + release.version + ":" + reason); return false; }
      return true;
    }));
  }
  const permitted = (id: string, predicate: (value: Release) => boolean): readonly number[] =>
    (candidates.get(id) ?? []).flatMap((candidate, index) => predicate(candidate) ? [index + 1] : []);
  const artifact = (requirement: Requirement): RankRequirement => ({ package: requirement.id,
    ranks: permitted(requirement.id, candidate => matches(candidate.version, requirement.range)) });
  const merge = (requirements: readonly RankRequirement[]): readonly RankRequirement[] => {
    const combined = new Map<string, readonly number[]>();
    for (const requirement of requirements) {
      const current = combined.get(requirement.package);
      combined.set(requirement.package, current === undefined ? requirement.ranks : current.filter(rank => requirement.ranks.includes(rank)));
    }
    return [...combined].sort(([a], [b]) => lexical(a, b)).map(([name, ranks]) => ({ package: name, ranks }));
  };
  const packages = [...candidates].map(([name, versions]) => ({ name, candidates: versions.map((release, index) => ({ rank: index + 1,
    dependencies: merge([...release.requires.map(artifact), ...release.pointRequirements.flatMap(requirement => {
      if (requirement.owner.kind === "host" || requirement.optional) return [];
      const owner = requirement.owner;
      demand(input.plugins.includes(owner.id), "input-incomplete", owner.id);
      return [{ package: owner.id, ranks: permitted(owner.id, candidate => candidate.publisher === owner.publisher
        && candidate.pointOffers.some(offer => supports(offer, requirement))) }];
    }), ...release.peers.map(requirement => {
      const provider = peers.get(requirement.id)?.at(0);
      if (provider === undefined) { return refuse("missing-peer", requirement.id); }
      demand(input.plugins.includes(provider), "input-incomplete", provider);
      return { package: provider, ranks: permitted(provider, candidate => candidate.provides.some(capability =>
        capability.id === requirement.id && matches(capability.version, requirement.range))) };
    })]),
  })) }));
  return { input: { packages, roots: merge(roots.map(artifact)), max_turns: input.limits.turns, max_diagnostics: input.limits.diagnostics },
    candidates, roots, excluded: excluded.sort(lexical), peers };
}

function explain(row: EngineDiagnostic, normalized: Normalized): string {
  const releases = (id: string, ranks: readonly number[]): readonly Release[] => ranks.flatMap(rank => {
    const value = rank < 1 ? undefined : normalized.candidates.get(id)?.at(rank - 1);
    return value === undefined ? [] : [value];
  });
  const source = row.package === "@root" ? sorted(normalized.roots) : releases(row.package, row.ranks).map(release => ({
    id: release.id, version: release.version, digest: release.digest, requires: requirements(release.requires), peers: requirements(release.peers) }));
  return JSON.stringify({ kind: row.kind, source, ...(row.dependency === undefined ? {} : { dependency: row.dependency,
    eligible: releases(row.dependency, row.allowed ?? []).map(value => ({ version: value.version, digest: value.digest })) }),
    ...(row.reason === undefined ? {} : { reason: row.reason }) });
}

function checkCycles(selected: ReadonlyMap<string, Release>, input: PlannerInput,
  peers: ReadonlyMap<string, readonly string[]>): void {
  const depths = new Map<string, number>();
  const active = new Set<string>();
  const path: string[] = [];
  const visit = (id: string): number => {
    if (active.has(id)) { refuse("unsupported-selected-cycle", ...path.slice(path.indexOf(id)), id); }
    const cached = depths.get(id);
    if (cached !== undefined) {
      demand(path.length + cached <= input.limits.depth, "budget-exhausted", "depth");
      return cached;
    }
    demand(path.length < input.limits.depth, "budget-exhausted", "depth");
    active.add(id); path.push(id);
    const release = selected.get(id);
    const dependencies = [...(release?.requires.map(value => value.id) ?? []), ...(release?.pointRequirements.flatMap(value => value.owner.kind === "plugin" && !value.optional ? [value.owner.id] : []) ?? []), ...(release?.peers.flatMap(value => peers.get(value.id) ?? []) ?? [])];
    let depth = 1;
    for (const dependency of [...new Set(dependencies)].sort(lexical)) { depth = Math.max(depth, 1 + visit(dependency)); }
    path.pop(); active.delete(id);
    // A previously visited suffix still contributes its full depth to a later root.
    depths.set(id, depth); return depth;
  };
  for (const id of [...selected.keys()].sort(lexical)) { visit(id); }
}

function optionals(selected: ReadonlyMap<string, Release>, input: PlannerInput,
  peers: ReadonlyMap<string, readonly string[]>): readonly OptionalBinding[] {
  const rows: OptionalBinding[] = [];
  for (const release of selected.values()) {
    for (const requirement of sorted(release.optional)) {
      let capability: Capability | undefined;
      let provider: OptionalBinding["provider"];
      if (peers.has(requirement.id)) {
        const id = peers.get(requirement.id)?.at(0);
        capability = id === undefined ? undefined : selected.get(id)?.provides.find(value => value.id === requirement.id);
        if (capability !== undefined && id !== undefined) provider = Object.freeze({ kind: "plugin", id });
      } else {
        capability = input.capabilities.find(value => value.id === requirement.id);
        if (capability !== undefined) provider = Object.freeze({ kind: "host" });
      }
      rows.push(Object.freeze({ owner: release.id, capability: requirement.id,
        status: capability === undefined ? "absent" : !matches(capability.version, requirement.range) ? "incompatible"
          : input.denied.includes(requirement.id) ? "denied" : "bound",
        ...(provider === undefined ? {} : { provider }) }));
    }
  }
  return Object.freeze(sorted(rows));
}

function lock(input: PlannerInput, normalized: Normalized, selected: ReadonlyMap<string, Release>, turns: number): PlanResult {
  checkCycles(selected, input, normalized.peers);
  const entries: readonly LockEntry[] = Object.freeze([...selected.values()].map(value => Object.freeze({
    publisher: value.publisher, id: value.id, version: value.version, target: value.target, digest: value.digest })));
  const delta: { readonly id: string; readonly action: "add" | "remove" | "replace" | "rebind" }[] = [];
  for (const entry of entries) {
    const old = input.prior?.entries.find(value => value.id === entry.id);
    if (old === undefined) { delta.push({ id: entry.id, action: "add" }); }
    else if (old.publisher !== entry.publisher || old.version !== entry.version || old.target !== entry.target || old.digest !== entry.digest) {
      delta.push({ id: entry.id, action: "replace" });
    }
  }
  for (const old of input.prior?.entries ?? []) { if (!selected.has(old.id)) { delta.push({ id: old.id, action: "remove" }); } }
  if (input.prior !== undefined) {
    const old = new Map(Object.entries(input.prior.peerBindings ?? {}));
    for (const id of [...new Set([...old.keys(), ...normalized.peers.keys()])].sort(lexical)) {
      if (JSON.stringify(old.get(id) ?? []) !== JSON.stringify(normalized.peers.get(id) ?? [])) { delta.push({ id, action: "rebind" }); }
    }
  }
  const allowed = new Map<string, readonly string[]>([["add", input.changes.add], ["remove", input.changes.remove],
    ["replace", input.changes.replace], ["rebind", input.changes.rebind ?? []]]);
  const unauthorized = delta.filter(change => !(allowed.get(change.action) ?? []).includes(change.id));
  demand(unauthorized.length === 0, "change-set-exceeded", ...sorted(unauthorized).map(value => value.action + ":" + value.id));
  const optional = optionals(selected, input, normalized.peers);
  const pointBindings: readonly PointBinding[] = Object.freeze(sorted([...selected.values()].flatMap(release => release.pointRequirements.map(requirement => {
    const provider = requirement.owner.kind === "plugin" ? selected.get(requirement.owner.id) : undefined;
    const offers = requirement.owner.kind === "host" ? input.points.map(value => ({ ...value, point: value.id })) : provider?.pointOffers ?? [];
    const present = requirement.owner.kind === "host" || provider !== undefined;
    demand(provider === undefined || requirement.owner.kind === "host" || provider.publisher === requirement.owner.publisher, "incompatible-point-binding", release.id, requirement.point);
    const outcome = pointOutcome(offers, requirement, present);
    demand(outcome === undefined || (requirement.optional && outcome !== "forbidden-operation"), "incompatible-point-binding", release.id, requirement.point);
    if (outcome === "forbidden-operation") return refuse("incompatible-point-binding", release.id, requirement.point);
    const base = { consumer: entries.find(value => value.id === release.id)!, requirement: Object.freeze({ contributionId: requirement.contributionId, owner: requirement.owner.kind === "host" ? Object.freeze({ kind: "host" as const }) : Object.freeze({ kind: "plugin" as const, publisher: requirement.owner.publisher, id: requirement.owner.id }), point: requirement.point, revision: requirement.revision, operation: requirement.operation, dataContract: requirement.dataContract, dataRevision: requirement.dataRevision, optional: requirement.optional }),
      ...(provider !== undefined ? { provider: entries.find(value => value.id === provider.id)! } : {}),
      ...(requirement.owner.kind === "host" ? { hostRevision: input.hostRevision } : {}) };
    return outcome === undefined ? Object.freeze({ ...base, status: "bound" as const }) : Object.freeze({ ...base, status: "absent" as const, reason: outcome });
  }))));
  if (input.prior !== undefined) {
    demand(Array.isArray(input.prior.pointBindings), "invalid-prior-point-bindings");
    const consumers = input.prior.entries.filter(value => selected.has(value.id)).map(value => value.id);
    for (const consumer of consumers) {
      const previous = input.prior.pointBindings.filter(value => value.consumer.id === consumer);
      const current = pointBindings.filter(value => value.consumer.id === consumer);
      if (JSON.stringify(sorted(previous.map(pointBindingKey))) !== JSON.stringify(sorted(current.map(pointBindingKey)))) {
        demand(input.changes.rebind?.includes(consumer) === true, "change-set-exceeded", "rebind:" + consumer);
        delta.push({ id: consumer, action: "rebind" });
      }
    }
  }
  const canonical = JSON.stringify({ policy, snapshot: input.snapshot, window: input.window, scope: input.scope, target: input.target,
    expectedRevision: input.expectedRevision, roots: normalized.roots, peerBindings: Object.fromEntries(Object.entries(input.peerBindings).sort(([a], [b]) => lexical(a, b))),
    entries, optional, pointBindings });
  return Object.freeze({ status: "planned", canonical, entries, optional, pointBindings, delta: Object.freeze(sorted(delta).map(value => Object.freeze(value))), turns });
}

/** This adapter plans inert data only. It does not install, grant, load or evaluate plugins. */
export function plan(input: PlannerInput, engine: Engine): PlanResult {
  let turns = 0;
  try {
    const normalized = normalize(input);
    const result = engine.solve(normalized.input); turns = result.turns;
    if (result.status === "budget-exhausted") { return { status: "refused", reason: "budget-exhausted", details: [result.budget], turns }; }
    if (result.status === "unsatisfiable") {
      const details = [...new Set([...result.diagnostics.map(value => explain(value, normalized)), ...normalized.excluded])].sort(lexical);
      demand(details.length <= input.limits.diagnostics, "budget-exhausted", "diagnostics");
      return { status: "refused", reason: "unsatisfiable", details, turns };
    }
    const selected = new Map<string, Release>();
    for (const [id, rank] of Object.entries(result.selected).sort(([a], [b]) => lexical(a, b))) {
      const release = normalized.candidates.get(id)?.at(rank - 1);
      if (release === undefined) { throw new Error("engine-selected-outside-universe"); }
      selected.set(id, release);
    }
    return lock(input, normalized, selected, turns);
  } catch (cause) {
    if (cause instanceof Refusal) { return { status: "refused", reason: cause.reason, details: cause.details, turns }; }
    throw cause;
  }
}
