import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import {
  CatalogRefusal, assertCatalogCandidateCaptures, createCatalogRouter, resolveCatalogCandidates,
  type CatalogCandidateQuery, type CatalogSourceDescriptor,
} from "@extension-foundation/catalog";
import { bootstrapCatalogCache, readCatalog } from "@extension-foundation/node-catalog";
import {
  artifactPlannerPolicy, createArtifactPlanner, readReleaseManifest, type PlannerInput, type Release,
} from "@extension-foundation/artifact-planner";
import {
  ArtifactError, createNodeArtifactVerifier, type ArtifactBinding, type NodeArtifactTools, type VerifiedNodeArtifact,
} from "@extension-foundation/node-artifact";
import type { SignedInput } from "./consumer.js";

export interface JoinedInputs {
  readonly source: CatalogSourceDescriptor;
  readonly query: CatalogCandidateQuery;
  readonly bootstrap: readonly number[];
  readonly metadataDirectory: string;
  readonly targetDirectory: string;
  readonly tools: NodeArtifactTools;
  readonly stagingRoot: string;
  readonly artifacts: readonly SignedInput[];
  readonly scope: string;
  readonly roots: PlannerInput["roots"];
  readonly policy?: string;
  readonly turns?: number;
  readonly foreignAuthorityFor?: string;
}

interface CapturedCandidate {
  readonly artifact: VerifiedNodeArtifact;
  readonly manifest: string;
  readonly release: Release;
}
interface Quote {
  readonly issuer: string;
  readonly units: number;
  readonly credits: number;
  readonly tariffVersion: string;
}
interface Tariff {
  readonly version: string;
  readonly total: (units: number) => number;
}
interface QuoteModule {
  readonly create: (dependency: Tariff) => {
    readonly dependency: Tariff;
    readonly quote: (units: number, receive: (quote: Quote) => boolean) => { readonly quote: Quote; readonly accepted: boolean };
  };
}
const record = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);
const tariff = (value: unknown): value is Tariff =>
  record(value) && typeof value.version === "string" && typeof value.total === "function";
const quoteModule = (value: unknown): value is QuoteModule => record(value) && typeof value.create === "function";

/** Literal TEST wiring, using the same actually evaluated dependency through two typed ports. */
async function invokeSelected(selected: readonly CapturedCandidate[], scope: string) {
  const find = (id: string): CapturedCandidate => {
    const found = selected.find(value => value.release.id === id);
    assert.ok(found, `The selected fixture graph requires ${id}`);
    return found;
  };
  const dependency = find("extension.d");
  let mayEvaluate = false;
  let authorityCalls = 0;
  const binding = <Value>(validate: (value: unknown) => value is Value): ArtifactBinding<Value> => ({
    contract: "catalog/diamond", revision: 1, loader: "catalog-diamond-v1", validate,
    authorize: facts => { authorityCalls++; return mayEvaluate && facts.scope === scope; },
  });
  await assert.rejects(dependency.artifact.evaluate(binding(tariff)),
    (error: unknown) => error instanceof ArtifactError && error.code === "artifact.denied");
  mayEvaluate = true;
  const shared = (await dependency.artifact.evaluate(binding(tariff))).value;
  assert.equal(shared.version, dependency.release.version);
  const a = (await find("extension.a").artifact.evaluate(binding(quoteModule))).value.create(shared);
  const b = (await find("extension.b").artifact.evaluate(binding(quoteModule))).value.create(shared);
  assert.equal(a.dependency, shared);
  assert.equal(b.dependency, shared);
  let mayWrite = true;
  let receiverCalls = 0;
  const ledger: Quote[] = [];
  const receive = (quote: Quote): boolean => {
    receiverCalls++;
    if (!mayWrite) return false;
    ledger.push(Object.freeze({ ...quote }));
    return true;
  };
  const first = a.quote(2, receive);
  const second = b.quote(3, receive);
  mayWrite = false;
  const denied = a.quote(1, receive);
  return { first, second, denied, ledger, sharedDependency: a.dependency === b.dependency, authorityCalls, receiverCalls };
}

/** Disposable Host composition, with every mechanism obtained from its archive. */
export async function observe(input: JoinedInputs) {
  const previous = Object.getOwnPropertyDescriptor(globalThis, "efCatalogWitness");
  const witness = { evaluations: [] as string[], dependencyCalls: [] as { version: string; units: number }[], effects: 0 };
  Object.assign(globalThis, { efCatalogWitness: witness });
  const foreign: CatalogSourceDescriptor = { ...input.source, authorityId: "authority.other",
    metadataUrl: input.source.metadataUrl + "/unused", targetsUrl: input.source.targetsUrl + "/unused" };
  const router = createCatalogRouter({ sources: [input.source, foreign], namespaces: [],
    defaultAuthorityId: input.source.authorityId,
    exact: [{ extensionId: input.query.extensionId, authorityId: input.source.authorityId },
      ...(input.foreignAuthorityFor === undefined ? [] : [{ extensionId: input.foreignAuthorityFor, authorityId: foreign.authorityId }])] });
  let artifactDelegations = 0;
  let plannerCalls = 0;
  let phase: "catalog" | "capture" | "planner" | "invocation" = "catalog";
  const catalogReads: string[] = [];
  const captures: CapturedCandidate[] = [];
  let exclusions: { id: string; version: string; reason: string }[] = [];
  let projection: Pick<PlannerInput, "snapshot" | "window" | "target" | "complete" | "plugins" | "scope"> | null = null;
  const observations = () => ({ catalogReads, artifactDelegations, plannerCalls, captures: captures.map(value => ({
    id: value.release.id, version: value.release.version, digest: value.artifact.facts.digest,
  })), exclusions, projection, evaluations: witness.evaluations.length, evaluated: witness.evaluations,
  dependencyCalls: witness.dependencyCalls, effects: witness.effects });
  try {
    bootstrapCatalogCache(input.source, input.metadataDirectory, Uint8Array.from(input.bootstrap));
    const candidates = await resolveCatalogCandidates(router, input.query, source => {
      catalogReads.push(source.authorityId);
      return readCatalog({ source, metadataDirectory: input.metadataDirectory,
        targetDirectory: input.targetDirectory, now: () => new Date() });
    });
    exclusions = candidates.excluded.map(({ release, reason }) => ({ id: release.extensionId, version: release.releaseVersion, reason }));
    phase = "capture";
    const verifier = createNodeArtifactVerifier({ tools: input.tools, stagingRoot: input.stagingRoot });
    for (const { signatureBytes, ...request } of input.artifacts) {
      artifactDelegations++;
      // Scope comes from the Host request, independently of catalog facts and
      // artifact transport inputs. An acquisition failure aborts the batch.
      const artifact = await verifier.verify({ ...request, expected: { ...request.expected, scope: input.scope },
        signatureBundle: Uint8Array.from(signatureBytes) });
      const manifest = new TextDecoder("utf-8", { fatal: true }).decode(artifact.readAsset("data/release.json"));
      captures.push({ artifact, manifest, release: readReleaseManifest(manifest, artifact.facts.digest) });
    }
    assertCatalogCandidateCaptures(candidates,
      captures.map(value => ({ artifact: value.artifact.facts, release: value.release })), input.scope);
    const publishers = new Map<string, string>();
    for (const captured of captures) {
      const previousPublisher = publishers.get(captured.release.id);
      if (previousPublisher !== undefined && previousPublisher !== captured.release.publisher) {
        assert.deepEqual(witness, { evaluations: [], dependencyCalls: [], effects: 0 });
        return { status: "refused", phase, reason: "publisher-namespace-collision", ...observations() };
      }
      publishers.set(captured.release.id, captured.release.publisher);
    }
    projection = { snapshot: candidates.facts.checkpoint.contentDigest, window: candidates.window.id,
      target: candidates.window.target, complete: candidates.window.complete,
      plugins: candidates.window.plugins.map(query => query.extensionId), scope: input.scope };
    phase = "planner";
    const planner = await createArtifactPlanner(Uint8Array.from(await readFile(fileURLToPath(import.meta.resolve("@extension-foundation/artifact-planner/solver.wasm")))));
    const plannerInput: PlannerInput = {
      policy: input.policy ?? artifactPlannerPolicy, ...projection, releases: captures.map(value => value.release),
      manifests: Object.fromEntries(captures.map(value => [value.artifact.facts.digest, value.manifest])),
      expectedRevision: "host.fixture.1", hostRevision: "host.fixture.1",
      roots: input.roots, bundles: [], capabilities: [], peerBindings: {},
      points: [{ id: "catalog/quote", revision: 1, operations: ["add"], dataContract: "catalog/quote-options", dataRevision: 1 }], denied: [],
      changes: { add: ["extension.a", "extension.b", "extension.d"], remove: [], replace: [] },
      limits: { bytes: 65_536, candidates: 16, packages: 16, edges: 32, depth: 16, turns: input.turns ?? 512, diagnostics: 16 },
    };
    plannerCalls++;
    const planned = planner.plan(plannerInput);
    if (planned.status === "refused") {
      assert.deepEqual(witness, { evaluations: [], dependencyCalls: [], effects: 0 });
      return { status: "refused", phase, reason: planned.reason, details: planned.details, turns: planned.turns, ...observations() };
    }
    assert.deepEqual(witness, { evaluations: [], dependencyCalls: [], effects: 0 }, "Catalog, capture and planning do not evaluate code or grant effects");
    const selected = planned.entries.map(entry => {
      const captured = captures.find(value => value.artifact.facts.digest === entry.digest);
      assert.ok(captured && captured.release.publisher === entry.publisher && captured.release.id === entry.id && captured.release.version === entry.version && captured.release.target === entry.target);
      return captured;
    });
    phase = "invocation";
    const result = await invokeSelected(selected, input.scope);
    return { status: "used", authorityId: candidates.source.authorityId, catalogDigest: candidates.facts.checkpoint.contentDigest,
      plannerPolicy: plannerInput.policy, plannedEntries: planned.entries, canonical: planned.canonical, turns: planned.turns,
      ...observations(), result,
      publicRoots: ["@extension-foundation/catalog", "@extension-foundation/node-catalog", "@extension-foundation/artifact-planner",
        "@extension-foundation/node-artifact"].map(name => import.meta.resolve(name)) };
  } catch (error) {
    if (!(error instanceof CatalogRefusal) && !(error instanceof ArtifactError)) throw error;
    assert.deepEqual(witness, { evaluations: [], dependencyCalls: [], effects: 0 });
    return { status: "refused", phase, reason: error instanceof CatalogRefusal ? error.reason : error.code, ...observations() };
  } finally {
    try { assert.deepEqual(await readdir(input.stagingRoot), [], "Native capture staging must be empty after every outcome"); }
    finally {
      if (previous === undefined) Reflect.deleteProperty(globalThis, "efCatalogWitness");
      else Object.defineProperty(globalThis, "efCatalogWitness", previous);
    }
  }
}
