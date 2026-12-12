import { deepEqual, equal, ok, rejects, throws } from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import {
  assertCatalogCandidateCaptures, CatalogRefusal, createCatalogRouter, parseCatalogSnapshot,
  resolveCatalogCandidates, resolveCatalogRelease, selectCatalogRelease,
  type CatalogCandidateCapture, type CatalogFailure, type CatalogQuery, type CatalogRelease,
} from "../../../src/features/catalog-resolution/index.ts";

const source = { authorityId: "authority.primary", metadataUrl: "https://catalog.example/metadata",
  targetsUrl: "https://catalog.example/targets", bootstrapRootDigest: "sha256:" + "1".repeat(64) };
const anchor = { extensionId: "extension.a", namespacePath: ["namespace.tools"] };
const target = "node/fixture";
const scope = "space/fixture";
const query = { ...anchor, target };
const covered = [anchor, { extensionId: "extension.d", namespacePath: ["namespace.tools"] },
  { extensionId: "extension.e", namespacePath: ["namespace.tools"] }, { extensionId: "extension.empty", namespacePath: ["namespace.tools"] }];
const rows: readonly CatalogRelease[] = [
  { digest: "sha256:" + "a".repeat(64), extensionId: "extension.a", namespacePath: ["namespace.tools"], publisherId: "publisher/fixture",
    releaseVersion: "2.0.0", repository: "registry.example/a", status: "active" },
  { digest: "sha256:" + "b".repeat(64), extensionId: "extension.a", namespacePath: ["namespace.tools"], publisherId: "publisher/fixture",
    releaseVersion: "1.0.0", repository: "registry.example/a", status: "deprecated" },
  { digest: "sha256:" + "c".repeat(64), extensionId: "extension.a", namespacePath: ["namespace.tools"], publisherId: "publisher/fixture",
    releaseVersion: "0.9.0", repository: "registry.example/a", status: "yanked" },
  { digest: "sha256:" + "d".repeat(64), extensionId: "extension.d", namespacePath: ["namespace.tools"], publisherId: "publisher/fixture",
    releaseVersion: "1.0.0", repository: "registry.example/d", status: "quarantined" },
  { digest: "sha256:" + "e".repeat(64), extensionId: "extension.e", namespacePath: ["namespace.tools"], publisherId: "publisher/fixture",
    releaseVersion: "1.0.0", repository: "registry.example/e", status: "revoked" },
];
// Independently authored closed records in canonical key order. No production encoder is used.
const body = { authorityId: source.authorityId, createdAt: "2026-12-01T00:00:00.000Z", expiresAt: "2026-12-31T00:00:00.000Z",
  releases: rows, schemaVersion: 2, version: 7,
  window: { complete: true, id: "window.candidates", plugins: covered, target } };
const encoded = (patch: Readonly<Record<string, unknown>> = {}): Uint8Array =>
  new TextEncoder().encode(JSON.stringify({ ...body, ...patch }));
const facts = (patch: Readonly<Record<string, unknown>> = {}) => {
  const bytes = encoded(patch);
  return parseCatalogSnapshot(bytes, source.authorityId, "sha256:" + createHash("sha256").update(bytes).digest("hex"),
    undefined, new Date("2026-12-12T00:00:00.000Z"));
};
const router = createCatalogRouter({ sources: [source], exact: [], namespaces: [{ namespacePath: ["namespace.tools"], authorityId: source.authorityId }] });
const refusal = (reason: CatalogFailure) => (error: unknown): boolean => error instanceof CatalogRefusal && error.reason === reason;
const identity = (release: CatalogRelease): string => release.extensionId + "@" + release.releaseVersion;

test("one signed window preserves multiple versions, moderation exclusions, empty coverage and exact provenance", async () => {
  const original = facts();
  const calls: string[] = [];
  const routed: string[] = [];
  const selected = await resolveCatalogCandidates({ select(value: CatalogQuery) {
    routed.push(value.extensionId); return router.select(value);
  } }, query, async chosen => { calls.push(chosen.authorityId); return original; });
  deepEqual(calls, ["authority.primary"]);
  deepEqual(routed, ["extension.a", "extension.d", "extension.e", "extension.empty"]);
  equal(selected.facts, original);
  equal(selected.window, original.snapshot.window);
  equal(selected.source, router.select(query));
  deepEqual(selected.eligible.map(identity), ["extension.a@2.0.0", "extension.a@1.0.0"]);
  deepEqual(selected.excluded.map(item => [identity(item.release), item.reason]), [
    ["extension.a@0.9.0", "release-yanked"], ["extension.d@1.0.0", "release-quarantined"], ["extension.e@1.0.0", "release-revoked"],
  ]);
  deepEqual(selected.window.plugins.map(plugin => plugin.extensionId), ["extension.a", "extension.d", "extension.e", "extension.empty"]);
  for (const value of [selected, selected.eligible, selected.excluded, selected.excluded.at(0), selected.window,
    selected.window.plugins, selected.window.plugins.at(0)?.namespacePath]) ok(Object.isFrozen(value));
});

test("an exact release requires its version and preserves the captured request across the read", async () => {
  const input = { ...anchor, namespacePath: [...anchor.namespacePath], releaseVersion: "1.0.0" };
  const selected = await resolveCatalogRelease(router, input, async () => {
    input.extensionId = "extension.changed"; input.namespacePath.splice(0, 1, "namespace.changed"); input.releaseVersion = "2.0.0";
    return facts();
  });
  equal(selected.release.digest, "sha256:" + "b".repeat(64));
  equal(selected.release.status, "deprecated");
  throws(() => selectCatalogRelease(facts(), { ...anchor, releaseVersion: "9.0.0" }), refusal("release-not-found"));
  // @ts-expect-error Exact lookup cannot silently select the first or newest version.
  throws(() => selectCatalogRelease(facts(), anchor), refusal("invalid-route"));
  let reads = 0;
  // @ts-expect-error The asynchronous exact lookup also requires an explicit version.
  await rejects(resolveCatalogRelease(router, anchor, async () => { reads++; return facts(); }), refusal("invalid-route"));
  equal(reads, 0);
});

test("candidate query namespace and target are captured before the selected reader awaits", async () => {
  const input = { ...query, namespacePath: [...query.namespacePath] };
  const selected = await resolveCatalogCandidates(router, input, async () => {
    input.extensionId = "extension.changed"; input.namespacePath.splice(0, 1, "namespace.changed"); input.target = "browser/other";
    return facts();
  });
  equal(selected.window.target, "node/fixture");
  equal(selected.window.plugins.at(0)?.extensionId, "extension.a");
  let reads = 0;
  await rejects(resolveCatalogCandidates(router, { ...query, target: "" }, async () => { reads++; return facts(); }), refusal("invalid-route"));
  equal(reads, 0);
});

test("routing covered empty queries cannot fall back to a different authority", async () => {
  const other = { ...source, authorityId: "authority.other" };
  const selectedRouter = createCatalogRouter({ sources: [source, other], exact: [{ extensionId: anchor.extensionId, authorityId: source.authorityId }],
    namespaces: [], defaultAuthorityId: other.authorityId });
  const reads: string[] = [];
  await rejects(resolveCatalogCandidates(selectedRouter, query, async chosen => {
    reads.push(chosen.authorityId); return facts({ releases: [], window: { ...body.window, plugins: [anchor, covered.at(3)] } });
  }), refusal("wrong-authority"));
  deepEqual(reads, ["authority.primary"]);
  await rejects(resolveCatalogCandidates(selectedRouter, query, async () => { throw new CatalogRefusal("trust-verification-failed"); }),
    refusal("trust-verification-failed"));
});

test("anchor coverage, exact namespace and requested target are separate from routing authority", async () => {
  const selectedRouter = createCatalogRouter({ sources: [source], exact: [{ extensionId: anchor.extensionId, authorityId: source.authorityId }],
    namespaces: [], defaultAuthorityId: source.authorityId });
  await rejects(resolveCatalogCandidates(selectedRouter, query, async () => facts({ releases: [],
    window: { ...body.window, plugins: [{ ...anchor, namespacePath: ["namespace.other"] }] } })), refusal("wrong-namespace"));
  await rejects(resolveCatalogCandidates(selectedRouter, query, async () => facts({ releases: [],
    window: { ...body.window, plugins: [] } })), refusal("input-incomplete"));
  await rejects(resolveCatalogCandidates(selectedRouter, { ...query, target: "browser/fixture" }, async () => facts()), refusal("wrong-target"));
  const incomplete = facts({ window: { ...body.window, complete: false } });
  equal(incomplete.snapshot.window.complete, false, "An incomplete signed window is valid data");
  await rejects(resolveCatalogCandidates(selectedRouter, query, async () => incomplete), refusal("input-incomplete"));
});

test("closed schema rejects ambiguous coverage, duplicate releases, undeclared namespaces and both finite budget overruns", () => {
  const first = rows.at(0)!;
  for (const patch of [
    { schemaVersion: 1 },
    { window: { ...body.window, complete: "true" } },
    { window: { ...body.window, extra: true } },
    { window: { ...body.window, plugins: [...covered, { ...anchor, namespacePath: ["namespace.other"] }] } },
    { releases: [first, { ...first, digest: "sha256:" + "f".repeat(64) }] },
    { releases: [{ ...first, extensionId: "extension.uncovered" }] },
    { releases: [{ ...first, namespacePath: ["namespace.other"] }] },
    { releases: [], window: { ...body.window, plugins: Array.from({ length: 129 }, (_, index) => ({ extensionId: "extension.p" + index, namespacePath: ["namespace.tools"] })) } },
    { releases: Array.from({ length: 129 }, (_, index) => ({ ...first, releaseVersion: "1.0." + index })) },
  ]) throws(() => facts(patch), refusal("invalid-catalog"));
  equal(facts({ releases: [], window: { ...body.window, plugins: Array.from({ length: 128 }, (_, index) =>
    ({ extensionId: "extension.p" + index, namespacePath: ["namespace.tools"] })) } }).snapshot.window.plugins.length, 128);
  equal(facts({ releases: Array.from({ length: 128 }, (_, index) => ({ ...first, releaseVersion: "1.0." + index })) }).snapshot.releases.length, 128);
  throws(() => parseCatalogSnapshot(new Uint8Array(65_537), source.authorityId, "sha256:" + "a".repeat(64), undefined, new Date()), refusal("catalog-too-large"));
  const duplicatedKey = new TextDecoder().decode(encoded()).replace('"complete":true', '"complete":true,"complete":true');
  throws(() => parseCatalogSnapshot(new TextEncoder().encode(duplicatedKey), source.authorityId, "sha256:" + "a".repeat(64),
    undefined, new Date("2026-12-12T00:00:00.000Z")), refusal("invalid-catalog"));
});

test("candidate permutations preserve semantic eligibility while retaining different signed snapshot identities", async () => {
  const first = await resolveCatalogCandidates(router, query, async () => facts());
  const second = await resolveCatalogCandidates(router, query, async () => facts({ releases: [...rows].reverse(),
    window: { ...body.window, plugins: [...covered].reverse() } }));
  for (const selected of [first, second]) {
    deepEqual(selected.eligible.map(identity).toSorted(), ["extension.a@1.0.0", "extension.a@2.0.0"]);
    deepEqual(selected.excluded.map(value => value.reason).toSorted(), ["release-quarantined", "release-revoked", "release-yanked"]);
  }
  ok(first.facts.checkpoint.contentDigest !== second.facts.checkpoint.contentDigest);
});

const captures: readonly CatalogCandidateCapture[] = [
  { artifact: { publisher: "publisher/fixture", repository: "registry.example/a", digest: "sha256:" + "a".repeat(64), target, scope },
    release: { publisher: "publisher/fixture", id: "extension.a", version: "2.0.0", digest: "sha256:" + "a".repeat(64), target } },
  { artifact: { publisher: "publisher/fixture", repository: "registry.example/a", digest: "sha256:" + "b".repeat(64), target, scope },
    release: { publisher: "publisher/fixture", id: "extension.a", version: "1.0.0", digest: "sha256:" + "b".repeat(64), target } },
];

test("capture binding requires every eligible candidate including the unselected newer version", async () => {
  const selected = await resolveCatalogCandidates(router, query, async () => facts());
  assertCatalogCandidateCaptures(selected, captures, scope);
  assertCatalogCandidateCaptures(selected, [...captures].reverse(), scope);
  throws(() => assertCatalogCandidateCaptures(selected, captures.slice(1), scope), refusal("input-incomplete"));
  throws(() => assertCatalogCandidateCaptures(selected, [], scope), refusal("input-incomplete"));
  throws(() => assertCatalogCandidateCaptures(selected, [...captures, captures.at(0)!], scope), refusal("artifact-metadata-mismatch"));
  throws(() => assertCatalogCandidateCaptures(selected, captures, "space/other"), refusal("artifact-metadata-mismatch"));
  const excludedOnly = await resolveCatalogCandidates(router, query, async () => facts({ releases: rows.map(row => ({ ...row, status: "revoked" })) }));
  equal(excludedOnly.eligible.length, 0);
  equal(excludedOnly.window.plugins.length, 4);
  assertCatalogCandidateCaptures(excludedOnly, [], scope);
});

test("capture binding checks both artifact and its parsed release identity without granting trust", async () => {
  const selected = await resolveCatalogCandidates(router, query, async () => facts());
  const first = captures.at(0)!;
  for (const changed of [
    { ...first, artifact: { ...first.artifact, publisher: "publisher/other" } },
    { ...first, artifact: { ...first.artifact, repository: "registry.example/other" } },
    { ...first, artifact: { ...first.artifact, digest: "sha256:" + "f".repeat(64) } },
    { ...first, artifact: { ...first.artifact, target: "browser/other" } },
    { ...first, artifact: { ...first.artifact, scope: "space/other" } },
    { ...first, release: { ...first.release, publisher: "publisher/other" } },
    { ...first, release: { ...first.release, id: "extension.outside" } },
    { ...first, release: { ...first.release, version: "9.0.0" } },
    { ...first, release: { ...first.release, digest: "sha256:" + "f".repeat(64) } },
    { ...first, release: { ...first.release, target: "browser/other" } },
  ]) throws(() => assertCatalogCandidateCaptures(selected, [changed, captures.at(1)!], scope), refusal("artifact-metadata-mismatch"));
});
