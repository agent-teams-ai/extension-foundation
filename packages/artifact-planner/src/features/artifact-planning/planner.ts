import { compare, satisfies, valid, validRange } from "semver";
import { record, type Engine, type EngineDiagnostic, type EngineInput, type RankRequirement } from "./engine.ts";
import type { Capability, LockEntry, OptionalBinding, PlannerInput, PlanResult, Release, Requirement } from "./model.ts";

export const artifactPlannerPolicy = "extension.artifact-planning/v2";
const policy = Object.freeze({ id: artifactPlannerPolicy, engine: "pubgrub/65355b4a1192c5a0fadb81f301e6dea713ae78d8", semver: "7.8.5", adapter: "extension-artifact-planner-v2" });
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
    extensions: sorted(release.extensions.map(value => ({ point: value.point, revision: value.revision, operation: value.operation }))), permissions: sorted(release.permissions) });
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
  const requirement = (value: unknown): Requirement => {
    const row = object(value, ["id", "range"]); const required = text(row.range); range(required);
    return Object.freeze({ id: text(row.id), range: required });
  };
  try {
    const decoded: unknown = JSON.parse(encoded);
    const row = object(decoded, ["publisher", "id", "version", "target", "requires", "host", "peers", "optional", "provides", "extensions", "permissions"]);
    const version = text(row.version);
    demand(valid(version) !== null && /^sha256:[0-9a-f]{64}$/u.test(digest), "invalid-release-manifest");
    return Object.freeze({ publisher: text(row.publisher), id: text(row.id), version, target: text(row.target), digest,
      requires: array(row.requires, requirement), host: array(row.host, requirement), peers: array(row.peers, requirement), optional: array(row.optional, requirement),
      provides: array(row.provides, value => {
        const capability = object(value, ["id", "version"]); const revision = text(capability.version);
        demand(valid(revision) !== null, "invalid-release-manifest"); return Object.freeze({ id: text(capability.id), version: revision });
      }),
      extensions: array(row.extensions, value => {
        const extension = object(value, ["point", "revision", "operation"]); const revision = extension.revision;
        if (typeof revision !== "number" || !Number.isSafeInteger(revision) || revision < 1) { return refuse("invalid-release-manifest"); }
        return Object.freeze({ point: text(extension.point), revision, operation: text(extension.operation) });
      }), permissions: array(row.permissions, text) });
  } catch (cause) { if (cause instanceof Refusal) { throw cause; } return refuse("invalid-release-manifest"); }
}
function range(value: string): void {
  demand(value.length <= 128 && validRange(value) !== null, "unsupported-range", value);
}
function captured(input: PlannerInput): readonly Release[] {
  demand(input.policy === artifactPlannerPolicy, "unsupported-policy", "input");
  demand(input.prior === undefined || input.prior.policy === artifactPlannerPolicy, "unsupported-policy", "prior");
  demand(input.complete, "input-incomplete", input.snapshot);
  demand(input.expectedRevision === input.hostRevision, "stale-host-revision", input.expectedRevision, input.hostRevision);
  demand(input.snapshot.length > 0 && input.window.length > 0 && input.scope.length > 0 && input.target.length > 0, "invalid-input-identity");
  for (const [name, limit] of Object.entries(input.limits)) { demand(Number.isSafeInteger(limit) && limit >= 0, "invalid-budget", name); }
  for (const [field, limit] of [["turns", input.limits.turns], ["diagnostics", input.limits.diagnostics]] as const) {
    demand(limit <= 0xffff_ffff, "invalid-budget", field);
  }
  demand(new TextEncoder().encode(JSON.stringify(input)).byteLength <= input.limits.bytes, "budget-exhausted", "bytes");
  demand(input.releases.length <= input.limits.candidates && input.plugins.length <= input.limits.packages, "budget-exhausted", "universe");
  demand(new Set(input.plugins).size === input.plugins.length && !input.plugins.includes("@root"), "duplicate-plugin-identity");
  demand(new Set(input.capabilities.map(value => value.id)).size === input.capabilities.length, "ambiguous-provider", "Host capability");
  for (const point of sorted(input.points)) {
    demand(Number.isSafeInteger(point.revision) && point.revision > 0, "invalid-point-revision", point.id);
  }
  demand(new Set(input.points.map(value => JSON.stringify([value.id, value.revision]))).size === input.points.length,
    "ambiguous-provider", "extension point");
  for (const [capability, providers] of Object.entries(input.peerBindings).sort(([a], [b]) => lexical(a, b))) {
    demand(providers.length === 1, "ambiguous-provider", capability);
  }
  for (const item of sorted(input.capabilities)) { demand(valid(item.version) !== null, "invalid-capability-version", item.id); }
  const manifests = new Map(Object.entries(input.manifests));
  let edges = 0;
  const ordered = [...input.releases].sort((a, b) => lexical(a.id, b.id) || lexical(a.version, b.version) || lexical(a.target, b.target) || lexical(a.digest, b.digest));
  for (const release of ordered) {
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
    edges += release.requires.length + release.peers.length;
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
  for (const extension of release.extensions) {
    const point = input.points.find(value => value.id === extension.point && value.revision === extension.revision);
    if (point === undefined || !point.operations.includes(extension.operation)) { return "unsupported-extension:" + extension.point; }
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
    dependencies: merge([...release.requires.map(artifact), ...release.peers.map(requirement => {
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
    const dependencies = [...(release?.requires.map(value => value.id) ?? []), ...(release?.peers.flatMap(value => peers.get(value.id) ?? []) ?? [])];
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
  const canonical = JSON.stringify({ policy, snapshot: input.snapshot, window: input.window, scope: input.scope, target: input.target,
    expectedRevision: input.expectedRevision, roots: normalized.roots, peerBindings: Object.fromEntries(Object.entries(input.peerBindings).sort(([a], [b]) => lexical(a, b))),
    entries, optional });
  return Object.freeze({ status: "planned", canonical, entries, optional, delta: Object.freeze(sorted(delta).map(value => Object.freeze(value))), turns });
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
