import { deepEqual, equal, ok, rejects, throws } from "node:assert/strict";
import test from "node:test";
import {
  assertCatalogSource, CatalogRefusal, createCatalogRouter, parseCatalogSnapshot,
  resolveCatalogRelease, selectCatalogRelease,
  type CatalogFailure, type CatalogSourceDescriptor,
} from "../../../src/features/catalog-resolution/index.ts";

const source: CatalogSourceDescriptor = {
  authorityId: "authority.primary", metadataUrl: "https://catalog.example/metadata",
  targetsUrl: "https://catalog.example/targets", bootstrapRootDigest: "sha256:" + "1".repeat(64),
};
const query = { extensionId: "extension.review", namespacePath: ["namespace.tools"], releaseVersion: "1.2.3" };
const digest = "sha256:" + "2".repeat(64);
// Independently written schema-2 bytes in canonical field order. No production
// serialization helper prepares its own expected result.
const encoded = '{"authorityId":"authority.primary","createdAt":"2026-12-01T00:00:00.000Z","expiresAt":"2026-12-31T00:00:00.000Z","releases":[{"digest":"sha256:' + "a".repeat(64) + '","extensionId":"extension.review","namespacePath":["namespace.tools"],"publisherId":"publisher/fixture","releaseVersion":"1.2.3","repository":"registry.example/plugins/review","status":"active"}],"schemaVersion":2,"version":2,"window":{"complete":true,"id":"window.review","plugins":[{"extensionId":"extension.review","namespacePath":["namespace.tools"]}],"target":"node/fixture"}}';
const now = new Date("2026-12-11T00:00:00.000Z");
const bytes = (value: string): Uint8Array => new TextEncoder().encode(value);
const refusal = (reason: CatalogFailure) => (error: unknown): boolean =>
  error instanceof CatalogRefusal && error.reason === reason;

test("an exact extension authority takes precedence over a matching namespace and default", () => {
  deepEqual(createCatalogRouter({
    sources: [source, { ...source, authorityId: "authority.other" }],
    exact: [{ extensionId: query.extensionId, authorityId: source.authorityId }],
    namespaces: [{ namespacePath: query.namespacePath, authorityId: "authority.other" }],
    defaultAuthorityId: "authority.other",
  }).select(query), {
    authorityId: "authority.primary", metadataUrl: "https://catalog.example/metadata",
    targetsUrl: "https://catalog.example/targets", bootstrapRootDigest: "sha256:" + "1".repeat(64),
  });
});

test("portable routing captures one authority before a useful immutable release lookup", async () => {
  const mutable = { ...source };
  const router = createCatalogRouter({ sources: [mutable], exact: [], namespaces: [
    { namespacePath: ["namespace.tools"], authorityId: source.authorityId },
  ] });
  mutable.authorityId = "authority.changed";
  let reads = 0;
  const selected = await resolveCatalogRelease(router, query, async chosen => {
    reads++;
    equal(chosen.authorityId, source.authorityId);
    return parseCatalogSnapshot(bytes(encoded), chosen.authorityId, digest, undefined, now);
  });
  equal(reads, 1);
  equal(selected.release.repository + "@" + selected.release.digest,
    "registry.example/plugins/review@sha256:" + "a".repeat(64));
  deepEqual(selected.facts.checkpoint, { authorityId: source.authorityId, version: 2, contentDigest: digest });
  ok(Object.isFrozen(selected.facts.snapshot.releases.at(0)?.namespacePath));
  ok(Object.isFrozen(selected.facts.checkpoint));
});

test("the portable schema rejects ambiguous JSON, BOM and unknown fields before facts escape", () => {
  for (const value of [encoded + "\n", encoded.replace('"schemaVersion":2', '"schemaVersion":2,"schemaVersion":2'),
    encoded.replace('"version":2', '"extra":false,"version":2'), "\uFEFF" + encoded,
    encoded.replace('"namespace.tools"', '"namespace.\\u0074ools"')]) {
    throws(() => parseCatalogSnapshot(bytes(value), source.authorityId, digest, undefined, now), refusal("invalid-catalog"));
  }
  throws(() => parseCatalogSnapshot(Uint8Array.of(0xff), source.authorityId, digest, undefined, now), refusal("invalid-catalog"));
});

test("expiry is strict at the boundary and accepted checkpoints refuse rollback and equivocation", () => {
  const facts = parseCatalogSnapshot(bytes(encoded), source.authorityId, digest, undefined, now);
  throws(() => parseCatalogSnapshot(bytes(encoded), source.authorityId, digest, facts.checkpoint,
    new Date("2026-12-31T00:00:00.000Z")), refusal("catalog-not-current"));
  throws(() => parseCatalogSnapshot(bytes(encoded.replace('"version":2', '"version":1')),
    source.authorityId, digest, facts.checkpoint, now), refusal("catalog-rollback"));
  throws(() => parseCatalogSnapshot(bytes(encoded), source.authorityId, "sha256:" + "3".repeat(64),
    facts.checkpoint, now), refusal("catalog-equivocation"));
  throws(() => parseCatalogSnapshot(bytes(encoded), source.authorityId, digest,
    { ...facts.checkpoint, authorityId: "authority.other" }, now), refusal("wrong-checkpoint"));
});

test("selected-authority failure cannot query a default authority or return a usable release", async () => {
  const other = { ...source, authorityId: "authority.other" };
  const router = createCatalogRouter({ sources: [source, other], namespaces: [],
    exact: [{ extensionId: query.extensionId, authorityId: source.authorityId }], defaultAuthorityId: other.authorityId });
  const reads: string[] = [];
  await rejects(resolveCatalogRelease(router, query, async chosen => {
    reads.push(chosen.authorityId);
    throw new CatalogRefusal("trust-verification-failed");
  }), refusal("trust-verification-failed"));
  deepEqual(reads, [source.authorityId]);
  const revoked = parseCatalogSnapshot(bytes(encoded.replace('"active"', '"revoked"')),
    source.authorityId, digest, undefined, now);
  throws(() => selectCatalogRelease(revoked, query), refusal("release-revoked"));
});

test("source identity validation does not admit an unbounded locator or malformed trust pin", () => {
  assertCatalogSource(source);
  for (const value of [{ ...source, bootstrapRootDigest: "latest" }, { ...source, authorityId: "mutable/alias" },
    { ...source, metadataUrl: "a".repeat(2_049) }]) {
    throws(() => assertCatalogSource(value), refusal("invalid-source"));
  }
});
