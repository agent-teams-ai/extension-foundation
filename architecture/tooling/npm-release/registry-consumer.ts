// An ordinary application that installed the released packages from npm by name.
// verify-registry.ts copies this file into a clean project outside the
// repository, type-checks it in NodeNext and Bundler modes and runs it.
import assert from "node:assert/strict";
import { createHash, generateKeyPairSync } from "node:crypto";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import * as planner from "@extension-foundation/artifact-planner";
import * as catalog from "@extension-foundation/catalog";
import * as core from "@extension-foundation/core";
import * as nodeArtifact from "@extension-foundation/node-artifact";
import * as nodeCatalog from "@extension-foundation/node-catalog";

interface Heading { readonly text: string }

const sha256 = (bytes: Uint8Array): nodeArtifact.Sha256 => `sha256:${createHash("sha256").update(bytes).digest("hex")}`;
const isSha256 = (value: string): value is nodeArtifact.Sha256 => /^sha256:[0-9a-f]{64}$/u.test(value);
const now = new Date("2026-12-11T00:00:00.000Z");
// The admitted ESM artifact profile is Linux x64; the same target flows catalog -> planner -> artifact.
const target = "node/linux/x64";

// 1. Every package root loads and exposes its documented entry points.
assert.deepEqual(Object.keys(planner).sort(), ["affectedChain", "artifactPlannerPolicy", "createArtifactPlanner", "readReleaseManifest", "releaseFrom", "releaseManifest"]);
for (const [name, value] of Object.entries({ matchPointContributions: core.matchPointContributions,
  createCatalogRouter: catalog.createCatalogRouter, readCatalogBundle: nodeCatalog.readCatalogBundle,
  createNodeArtifactVerifier: nodeArtifact.createNodeArtifactVerifier })) {
  assert.equal(typeof value, "function", name);
}

// 2. Catalog: one authority publishes one exact release for this Host target.
const manifest = JSON.stringify({ publisher: "publisher/registry-check", id: "extension.heading", version: "1.0.0",
  target, requires: [], host: [], peers: [], optional: [], provides: [], pointOffers: [], pointRequirements: [], permissions: [] });
const releaseDigest = sha256(new TextEncoder().encode(manifest));
const source = { authorityId: "authority.registry-check", metadataUrl: "https://catalog.example/metadata",
  targetsUrl: "https://catalog.example/targets", bootstrapRootDigest: `sha256:${"1".repeat(64)}` };
const snapshot = new TextEncoder().encode(JSON.stringify({ authorityId: source.authorityId,
  createdAt: "2026-12-01T00:00:00.000Z", expiresAt: "2026-12-31T00:00:00.000Z", releases: [{ digest: releaseDigest,
    extensionId: "extension.heading", namespacePath: ["namespace.tools"], publisherId: "publisher/registry-check",
    releaseVersion: "1.0.0", repository: "registry.example/plugins/heading", status: "active" }],
  schemaVersion: 2, version: 1, window: { complete: true, id: "window.registry-check",
    plugins: [{ extensionId: "extension.heading", namespacePath: ["namespace.tools"] }], target } }));
const router = catalog.createCatalogRouter({ sources: [source], namespaces: [],
  exact: [{ extensionId: "extension.heading", authorityId: source.authorityId }] });
const query = { extensionId: "extension.heading", namespacePath: ["namespace.tools"], releaseVersion: "1.0.0" };
const readAuthorities: string[] = [];
const candidates = await catalog.resolveCatalogCandidates(router, { ...query, target }, async selected => {
  readAuthorities.push(selected.authorityId);
  return catalog.parseCatalogSnapshot(snapshot, selected.authorityId, sha256(snapshot), undefined, now);
});
const release = catalog.selectCatalogRelease(candidates.facts, query);
assert.deepEqual(readAuthorities, [source.authorityId]);
assert.equal(release.digest, releaseDigest);
assert.throws(() => catalog.parseCatalogSnapshot(snapshot, source.authorityId, sha256(snapshot), undefined,
  new Date("2027-01-01T00:00:00.000Z")), catalog.CatalogRefusal);

// 3. Planner: the package's own solver.wasm plans exactly the selected release.
const wasmUrl = new URL(import.meta.resolve("@extension-foundation/artifact-planner/solver.wasm"));
const wasm = Uint8Array.from(await readFile(wasmUrl));
const artifactPlanner = await planner.createArtifactPlanner(wasm);
const captured = planner.readReleaseManifest(manifest, release.digest);
const input: planner.PlannerInput = { policy: planner.artifactPlannerPolicy, snapshot: sha256(snapshot),
  window: "window.registry-check", complete: true, plugins: [captured.id], releases: [captured],
  manifests: { [release.digest]: manifest }, scope: "registry-check/host", target,
  expectedRevision: "1", hostRevision: "1", roots: [{ id: captured.id, range: release.releaseVersion }], bundles: [],
  capabilities: [], peerBindings: {}, points: [], denied: [], changes: { add: [captured.id], remove: [], replace: [] },
  limits: { bytes: 65_536, candidates: 1, packages: 1, edges: 1, depth: 2, turns: 100, diagnostics: 10 } };
const plan = artifactPlanner.plan(input);
assert.equal(plan.status, "planned");
if (plan.status !== "planned") throw new Error("expected a planned release");
assert.deepEqual(plan.entries, [{ publisher: captured.publisher, id: captured.id, version: "1.0.0",
  target, digest: release.digest }]);
assert.deepEqual(artifactPlanner.plan({ ...input, policy: "unknown/v1" }),
  { status: "refused", reason: "unsupported-policy", details: ["input"], turns: 0 });

// 4. Core: the owner contract admits the valid contribution and omits an unknown optional one.
const point: core.OwnerExtensionPoint<Heading> = { id: "registry-check/heading", revision: 1, contracts: [{
  operation: "add", id: "registry-check/heading-options", revision: 1,
  validate(value): value is Heading {
    return typeof value === "object" && value !== null && Object.keys(value).length === 1 &&
      "text" in value && typeof value.text === "string" && value.text.length > 0;
  } }] };
const heading = { schemaVersion: 2, id: "document/heading", extensionPoint: { id: point.id, revision: 1 },
  contract: { id: "registry-check/heading-options", revision: 1 }, operation: "add", required: true,
  payload: { text: `Release ${plan.entries[0]!.version}` } };
const optional = { ...heading, id: "optional/unknown", required: false, extensionPoint: { id: "registry-check/unknown", revision: 1 } };
const matched = core.matchPointContributions([heading, optional], [point]);
assert.equal(matched.ok, true);
if (!matched.ok) throw new Error("expected matching contributions");
assert.equal(matched.selected[0]!.payload.text, "Release 1.0.0");
assert.equal(matched.omitted.length, 1);

// 5. Artifact: the planned digest becomes a pinned artifact request. Without the
// admitted native tools the verifier refuses before any network or evaluation.
const plannedDigest = plan.entries[0]!.digest;
assert.ok(isSha256(plannedDigest));
const staging = await mkdtemp(join(tmpdir(), "ef-registry-artifact-"));
try {
  const { publicKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
  const keyDigest = sha256(publicKey.export({ format: "der", type: "spki" }));
  const absent: nodeArtifact.NativeExecutable = { path: join(staging, "absent-tool"), digest: `sha256:${"0".repeat(64)}` };
  const verifier = nodeArtifact.createNodeArtifactVerifier({ tools: { oras: absent, cosign: absent }, stagingRoot: staging });
  await assert.rejects(verifier.verify({ repository: release.repository, digest: plannedDigest,
    transport: "https", signatureBundle: new TextEncoder().encode("{}"), trustedPublisher: { id: release.publisherId,
      publicKeyPem: publicKey.export({ format: "pem", type: "spki" }).toString(), keyDigest },
    expected: { target, scope: "registry-check/host", contract: "registry-check/heading-options",
      revision: 1, loader: "self-contained-esm-v1" } }),
  (error: unknown) => error instanceof nodeArtifact.ArtifactError && error.code === "artifact.tool");
} finally { await rm(staging, { recursive: true, force: true }); }

// 6. Node catalog: an offline bundle that skips an intermediate root is refused
//    before the TUF updater runs, so no catalog fact can come from it.
const bundle = await mkdtemp(join(tmpdir(), "ef-registry-catalog-"));
try {
  await mkdir(join(bundle, "metadata"));
  await mkdir(join(bundle, "offline", "metadata"), { recursive: true });
  await writeFile(join(bundle, "metadata", "root.json"), JSON.stringify({ signed: { version: 1 } }));
  await writeFile(join(bundle, "offline", "metadata", "3.root.json"), "{}");
  await assert.rejects(nodeCatalog.readCatalogBundle({ source, metadataDirectory: join(bundle, "metadata"),
    targetDirectory: join(bundle, "targets"), now: () => now }, join(bundle, "offline")),
  (error: unknown) => error instanceof catalog.CatalogRefusal && error.reason === "invalid-bundle");
} finally { await rm(bundle, { recursive: true, force: true }); }

console.log(JSON.stringify({ catalogRelease: release.digest, plannedEntries: plan.entries.length, wasmBytes: wasm.byteLength,
  coreSelected: matched.selected.length, coreOmitted: matched.omitted.length, artifactRefusal: "artifact.tool",
  nodeCatalogRefusal: "invalid-bundle" }));
