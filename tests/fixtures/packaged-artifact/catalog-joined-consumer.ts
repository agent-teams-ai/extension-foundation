import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import {
  CatalogRefusal, createCatalogRouter, resolveCatalogRelease,
  type CatalogQuery, type CatalogSourceDescriptor,
} from "@extension-foundation/catalog";
import { bootstrapCatalogCache, readCatalog } from "@extension-foundation/node-catalog";
import {
  artifactPlannerPolicy, createArtifactPlanner, readReleaseManifest, type PlannerInput,
} from "@extension-foundation/artifact-planner";
import { createNodeArtifactVerifier, type Sha256 } from "@extension-foundation/node-artifact";
import { observe as useArtifact, type FixtureInputs } from "./consumer.js";

export interface JoinedInputs {
  readonly source: CatalogSourceDescriptor;
  readonly query: CatalogQuery;
  readonly bootstrap: readonly number[];
  readonly metadataDirectory: string;
  readonly targetDirectory: string;
  readonly artifact: FixtureInputs;
  readonly policy?: string;
}

/** Disposable Host composition, with every mechanism obtained from its archive. */
export async function observe(input: JoinedInputs) {
  const witness = { evaluations: 0, effects: 0 };
  Object.assign(globalThis, { efArtifactWitness: witness });
  const router = createCatalogRouter({ sources: [input.source], namespaces: [],
    exact: [{ extensionId: input.query.extensionId, authorityId: input.source.authorityId }] });
  let artifactDelegations = 0;
  try {
    bootstrapCatalogCache(input.source, input.metadataDirectory, Uint8Array.from(input.bootstrap));
    const selected = await resolveCatalogRelease(router, input.query, source => readCatalog({
      source, metadataDirectory: input.metadataDirectory, targetDirectory: input.targetDirectory, now: () => new Date(),
    }));
    assert.equal(selected.release.publisherId, input.artifact.good.trustedPublisher.id);
    assert.equal(selected.release.digest, input.artifact.good.digest);
    assert.equal(selected.release.repository, input.artifact.good.repository);
    const { signatureBytes, ...request } = input.artifact.good;
    artifactDelegations++;
    const captured = await createNodeArtifactVerifier({ tools: input.artifact.tools, stagingRoot: input.artifact.stagingRoot })
      .verify({ ...request, signatureBundle: Uint8Array.from(signatureBytes) });
    // The release description is itself an inert layer in this exact signed OCI
    // closure. The planner receives no fabricated verification receipt.
    const manifest = new TextDecoder("utf-8", { fatal: true }).decode(captured.readAsset("data/release.json"));
    const release = readReleaseManifest(manifest, captured.facts.digest);
    assert.equal(release.publisher, selected.release.publisherId);
    assert.equal(release.id, selected.release.extensionId);
    assert.equal(release.version, selected.release.releaseVersion);
    assert.equal(release.target, captured.facts.target);
    const planner = await createArtifactPlanner(Uint8Array.from(await readFile(fileURLToPath(import.meta.resolve("@extension-foundation/artifact-planner/solver.wasm")))));
    const plannerInput: PlannerInput = {
      policy: input.policy ?? artifactPlannerPolicy, snapshot: selected.facts.checkpoint.contentDigest,
      window: "disposable.catalog-join", complete: true, plugins: [release.id], releases: [release],
      manifests: { [release.digest]: manifest }, scope: captured.facts.scope, target: captured.facts.target,
      expectedRevision: "host.fixture.1", hostRevision: "host.fixture.1",
      roots: [{ id: release.id, range: release.version }], bundles: [], capabilities: [], peerBindings: {},
      points: [{ id: "document/export", revision: 3, operations: ["add"] }], denied: [],
      changes: { add: [release.id], remove: [], replace: [] },
      limits: { bytes: 65_536, candidates: 16, packages: 16, edges: 32, depth: 16, turns: 512, diagnostics: 16 },
    };
    const planned = planner.plan(plannerInput);
    if (planned.status === "refused") {
      assert.deepEqual(witness, { evaluations: 0, effects: 0 });
      assert.deepEqual(await readdir(input.artifact.stagingRoot), []);
      return { status: "refused", phase: "planner", reason: planned.reason, artifactDelegations, ...witness };
    }
    assert.deepEqual(planned.entries, [{ publisher: release.publisher, id: release.id, version: release.version,
      target: release.target, digest: selected.release.digest }]);
    assert.deepEqual(witness, { evaluations: 0, effects: 0 }, "Catalog and planning never evaluate the plugin or confer grants");
    const plannedDigest = planned.entries[0]!.digest;
    assert.match(plannedDigest, /^sha256:[0-9a-f]{64}$/u);
    const result = await useArtifact({ ...input.artifact, good: { ...input.artifact.good,
      repository: selected.release.repository, digest: plannedDigest as Sha256 } });
    return { status: "used", authorityId: selected.source.authorityId, catalogDigest: selected.facts.checkpoint.contentDigest,
      plannerPolicy: plannerInput.policy, plannedEntries: planned.entries, artifactDelegations, result,
      roots: ["@extension-foundation/catalog", "@extension-foundation/node-catalog", "@extension-foundation/artifact-planner",
        "@extension-foundation/node-artifact"].map(name => import.meta.resolve(name)) };
  } catch (error) {
    if (!(error instanceof CatalogRefusal)) throw error;
    assert.deepEqual(witness, { evaluations: 0, effects: 0 });
    assert.equal(artifactDelegations, 0);
    return { status: "refused", phase: "catalog", reason: error.reason, artifactDelegations, ...witness };
  }
}
