import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test, { type TestContext } from "node:test";
import { fileURLToPath } from "node:url";
import { canonicalize } from "@tufjs/canonical-json";
import { createProcessExecutor } from "node-or-bun";
import { createNodeProcessAdapter } from "node-or-bun/node";
import {
  createCatalogRouter, resolveCatalogRelease, CatalogRefusal, type CatalogCheckpoint, type CatalogFacts, type CatalogFailure,
  type CatalogRelease, type CatalogSnapshot, type CatalogSourceDescriptor,
} from "@extension-foundation/catalog";
import {
  CatalogRepositoryFixture, createFixtureKeys, createFixtureRoot, createPublication, sha256, type Publication,
} from "./repository-fixture.ts";
import { bootstrapCatalogCache, readCatalog, readCatalogBundle, type CatalogReaderOptions } from "@extension-foundation/node-catalog";

const processExecutor = createProcessExecutor(createNodeProcessAdapter());
const query = { extensionId: "extension.review", namespacePath: ["namespace.tools"] };
const initialRelease: CatalogRelease = {
  ...query, publisherId: "publisher/fixture", releaseVersion: "1.0.0",
  repository: "registry.example/plugins/review", digest: "sha256:" + "a".repeat(64), status: "active",
};

async function fixture(t: TestContext, authorityId = "authority.primary") {
  const directory = mkdtempSync(join(tmpdir(), "ef-catalog-"));
  const server = new CatalogRepositoryFixture();
  await server.start();
  t.after(async () => { try { await server.close(); } finally { rmSync(directory, { recursive: true, force: true }); } });
  const instant = Date.now();
  const expires = new Date(instant + 3_600_000).toISOString(); // TEST validity window, not catalog policy.
  const keys = createFixtureKeys();
  const root = createFixtureRoot(1, keys, expires);
  server.files.set("/metadata/1.root.json", root);
  const source = server.descriptor(authorityId, root);
  const options: CatalogReaderOptions = {
    source, metadataDirectory: join(directory, "metadata"), targetDirectory: join(directory, "targets"), now: () => new Date(),
  };
  bootstrapCatalogCache(source, options.metadataDirectory, root);
  const catalog = (version: number, patch: Partial<CatalogSnapshot> = {}): CatalogSnapshot => ({
    schemaVersion: 2, authorityId, version, createdAt: new Date(instant - 60_000).toISOString(), expiresAt: expires,
    window: { id: "window.qualification", target: "node/fixture", complete: true, plugins: [query] },
    releases: [initialRelease], ...patch,
  });
  const publication = createPublication(catalog(1), keys);
  server.publish(publication);
  return { directory, server, source, options, keys, root, expires, catalog, publication };
}

function failure(reason: CatalogFailure, cause?: RegExp): (error: unknown) => boolean {
  return (error): boolean => {
    assert.ok(error instanceof CatalogRefusal);
    assert.equal(error.reason, reason);
    if (cause) {
      assert.ok(error.cause instanceof Error);
      assert.match(error.cause.message, cause);
    }
    return true;
  };
}

function metadataVersion(directory: string, role: string): number {
  const value: unknown = JSON.parse(readFileSync(join(directory, role + ".json"), "utf8"));
  assert.ok(typeof value === "object" && value !== null && "signed" in value);
  assert.ok(typeof value.signed === "object" && value.signed !== null && "version" in value.signed);
  assert.equal(typeof value.signed.version, "number");
  return value.signed.version as number;
}

async function childRead(options: CatalogReaderOptions, previous: CatalogCheckpoint, bundleDirectory?: string): Promise<CatalogFacts> {
  const result = await processExecutor.run({
    command: process.execPath,
    args: [fileURLToPath(new URL(import.meta.url.endsWith(".ts") ? "./consumer.ts" : "./consumer.js", import.meta.url)), JSON.stringify({
      source: options.source, metadataDirectory: options.metadataDirectory, targetDirectory: options.targetDirectory, previous,
      ...(bundleDirectory ? { bundleDirectory } : {}),
    })],
    cwd: process.cwd(), timeoutMs: 15_000, strictUtf8: true, maxCaptureBytesTotal: 100_000,
  });
  assert.equal(result.exitCode, 0, "catalog consumer failed");
  assert.equal(result.signal, null);
  return JSON.parse(result.stdout) as CatalogFacts;
}

function writeBundle(directory: string, publication: Publication, roots: ReadonlyMap<number, Buffer>): void {
  mkdirSync(join(directory, "metadata"), { recursive: true });
  mkdirSync(join(directory, "targets"), { recursive: true });
  for (const [path, bytes] of publication.files) writeFileSync(join(directory, path.slice(1)), bytes);
  for (const [version, bytes] of roots) writeFileSync(join(directory, "metadata", version + ".root.json"), bytes);
}

test("catalog routes select exact, longest immutable namespace ancestry or explicit default before any lookup", () => {
  const source = (authorityId: string): CatalogSourceDescriptor => ({ authorityId,
    metadataUrl: "https://catalog.example/metadata", targetsUrl: "https://catalog.example/targets", bootstrapRootDigest: "sha256:" + "1".repeat(64) });
  const sources = [source("exact"), source("parent"), source("nested"), source("default")];
  const routes = { sources, exact: [{ extensionId: "extension.exact", authorityId: "exact" }], namespaces: [
    { namespacePath: ["namespace.a"], authorityId: "parent" },
    { namespacePath: ["namespace.a", "namespace.b"], authorityId: "nested" },
  ], defaultAuthorityId: "default" };
  const router = createCatalogRouter(routes);
  assert.equal(router.select({ extensionId: "extension.exact", namespacePath: ["namespace.a", "namespace.b"] }).authorityId, "exact");
  assert.equal(router.select({ ...query, namespacePath: ["namespace.a", "namespace.b", "namespace.c"] }).authorityId, "nested");
  assert.equal(router.select({ ...query, namespacePath: ["namespace.a", "namespace.other"] }).authorityId, "parent");
  assert.equal(router.select({ ...query, namespacePath: ["namespace.ab"] }).authorityId, "default");
  assert.throws(() => createCatalogRouter({ ...routes, namespaces: [...routes.namespaces,
    { namespacePath: ["namespace.a", "namespace.b"], authorityId: "parent" }] }), failure("ambiguous-authority"));
  assert.throws(() => createCatalogRouter({ ...routes, exact: [...routes.exact, { extensionId: "extension.exact", authorityId: "parent" }] }), failure("ambiguous-authority"));
  assert.throws(() => createCatalogRouter({ sources, exact: [], namespaces: [] }).select(query), failure("unassigned-authority"));
  assert.throws(() => createCatalogRouter({ sources: [source("authority/fixture")], exact: [], namespaces: [] }), failure("invalid-route"));
  assert.throws(() => router.select({ ...query, namespacePath: ["namespace/fixture"] }), failure("invalid-route"));
  routes.namespaces[0]!.namespacePath[0] = "namespace.changed";
  assert.equal(router.select({ ...query, namespacePath: ["namespace.a"] }).authorityId, "parent", "router owns a detached route snapshot");
});

test("real TUF target bytes reach a separately restarted consumer and retain metadata rollback protection", async t => {
  const f = await fixture(t);
  const initial = await readCatalog(f.options);
  assert.equal(initial.checkpoint.contentDigest, sha256(f.publication.catalogBytes));
  assert.deepEqual(initial.snapshot.releases, [initialRelease]);
  assert.equal(initial.snapshot.releases[0]?.publisherId, "publisher/fixture", "preserve the admitted artifact publisher reference");
  assert.ok(f.server.requests.includes("/targets/" + sha256(f.publication.catalogBytes).slice(7) + ".catalog.json"));
  const second = createPublication(f.catalog(2, { releases: [{ ...initialRelease, releaseVersion: "2.0.0", digest: "sha256:" + "b".repeat(64) }] }), f.keys);
  f.server.publish(second);
  // The test consumer, not the adapter, owns its accepted checkpoint file.
  const checkpointFile = join(f.directory, "consumer-checkpoint.json");
  writeFileSync(checkpointFile, JSON.stringify(initial.checkpoint));
  const previous = JSON.parse(readFileSync(checkpointFile, "utf8")) as CatalogCheckpoint;
  const restarted = await childRead(f.options, previous);
  assert.equal(restarted.checkpoint.version, 2);
  assert.equal(restarted.checkpoint.contentDigest, sha256(second.catalogBytes));
  assert.equal(restarted.snapshot.releases[0]?.digest, "sha256:" + "b".repeat(64));
  assert.equal(metadataVersion(f.options.metadataDirectory, "timestamp"), 2);
  assert.equal(metadataVersion(f.options.metadataDirectory, "snapshot"), 2);
  const before = f.server.requests.length;
  f.server.publish(f.publication);
  await assert.rejects(readCatalog(f.options, restarted.checkpoint), failure("trust-verification-failed", /less than current/));
  assert.ok(f.server.requests.slice(before).every(path => !path.startsWith("/targets/")));
  assert.equal(metadataVersion(f.options.metadataDirectory, "timestamp"), 2);
});

test("root rotation verifies old and new thresholds, keeps authority identity and rejects a revoked targets key", async t => {
  const f = await fixture(t);
  const initial = await readCatalog(f.options);
  const nextKeys = createFixtureKeys();
  const nextRoot = createFixtureRoot(2, nextKeys, f.expires, [...f.keys.root.slice(0, 2), ...nextKeys.root.slice(0, 2)]);
  f.server.files.set("/metadata/2.root.json", nextRoot);
  f.server.publish(createPublication(f.catalog(2), nextKeys));
  const rotated = await readCatalog(f.options, initial.checkpoint);
  assert.equal(rotated.snapshot.authorityId, initial.snapshot.authorityId);
  assert.equal(metadataVersion(f.options.metadataDirectory, "root"), 2);
  assert.deepEqual(readFileSync(join(f.options.metadataDirectory, "root.json")), nextRoot);
  const before = f.server.requests.length;
  f.server.publish(createPublication(f.catalog(3), nextKeys, { targetsSigner: f.keys.targets }));
  await assert.rejects(readCatalog(f.options, rotated.checkpoint), failure("trust-verification-failed", /signed by 0\/1/));
  assert.ok(f.server.requests.slice(before).every(path => !path.startsWith("/targets/")));
  assert.equal(metadataVersion(f.options.metadataDirectory, "targets"), 2);
});

test("a replacement root cannot omit either old or new threshold evidence", async t => {
  for (const side of ["old", "new"] as const) await t.test("missing " + side + " threshold", async child => {
    const f = await fixture(child);
    const next = createFixtureKeys();
    const signers = side === "old" ? [...f.keys.root.slice(0, 1), ...next.root.slice(0, 2)] : [...f.keys.root.slice(0, 2), ...next.root.slice(0, 1)];
    f.server.files.set("/metadata/2.root.json", createFixtureRoot(2, next, f.expires, signers));
    f.server.publish(createPublication(f.catalog(2), next));
    await assert.rejects(readCatalog(f.options), failure("trust-verification-failed", /signed by 1\/2/));
    assert.equal(metadataVersion(f.options.metadataDirectory, "root"), 1);
    assert.equal(f.server.requests.filter(path => path.startsWith("/targets/")).length, 0);
  });
});

test("selected-authority expiry, outage, absence and revocation never fall back to a valid other authority", async t => {
  const primary = await fixture(t);
  const other = await fixture(t, "authority.other");
  const router = createCatalogRouter({ sources: [primary.source, other.source],
    exact: [{ extensionId: query.extensionId, authorityId: primary.source.authorityId }], namespaces: [], defaultAuthorityId: other.source.authorityId });
  let handoffs = 0;
  const resolve = async () => {
    const result = await resolveCatalogRelease(router, { ...query, releaseVersion: "1.0.0" }, source => readCatalog(source.authorityId === primary.source.authorityId ? primary.options : other.options));
    handoffs += 1;
    return result;
  };
  assert.equal((await resolve()).release.digest, initialRelease.digest);
  assert.equal(handoffs, 1);
  for (const [index, reason] of ["expired", "unavailable", "missing", "revoked", "quarantined", "yanked"].entries()) {
    const publication = createPublication(primary.catalog(index + 2, {
      releases: [{ ...initialRelease, status: reason === "revoked" || reason === "quarantined" || reason === "yanked" ? reason : "active" }],
    }), primary.keys, { ...(reason === "expired" ? { timestampExpires: new Date(Date.now() - 60_000).toISOString() } : {}), omitTarget: reason === "missing" });
    primary.server.publish(publication);
    primary.server.setUnavailable(reason === "unavailable");
    const expected: CatalogFailure = reason === "missing" ? "catalog-target-missing" : reason === "revoked" ? "release-revoked" :
      reason === "quarantined" ? "release-quarantined" : reason === "yanked" ? "release-yanked" : "trust-verification-failed";
    await assert.rejects(resolve(), failure(expected));
    assert.equal(handoffs, 1, reason + " must not reach the artifact/effect handoff");
    assert.equal(other.server.requests.length, 0, reason + " must not query the other authority");
  }
});

test("tampered target and interrupted publication refuse, then resume through the original persisted TUF state", async t => {
  const f = await fixture(t);
  const initial = await readCatalog(f.options);
  const second = createPublication(f.catalog(2), f.keys);
  f.server.publish(second);
  const targetPath = [...second.files.keys()].find(path => path.startsWith("/targets/"));
  assert.ok(targetPath);
  const changed = Buffer.from(second.catalogBytes.toString("utf8").replace(initialRelease.digest, "sha256:" + "d".repeat(64)));
  assert.equal(changed.length, second.catalogBytes.length);
  f.server.files.set(targetPath, changed);
  await assert.rejects(readCatalog(f.options, initial.checkpoint), failure("trust-verification-failed", /hash/i));
  f.server.publish(second);
  const restored = await childRead(f.options, initial.checkpoint);
  assert.equal(restored.checkpoint.contentDigest, sha256(second.catalogBytes));
  const third = createPublication(f.catalog(3), f.keys);
  f.server.files.set("/metadata/timestamp.json", third.timestampBytes);
  await assert.rejects(readCatalog(f.options, restored.checkpoint), failure("trust-verification-failed"));
  assert.equal(metadataVersion(f.options.metadataDirectory, "timestamp"), 3, "keep original accepted metadata, never reset root/cache");
  f.server.publish(third);
  const completed = await childRead(f.options, restored.checkpoint);
  assert.equal(completed.checkpoint.version, 3);
  assert.equal(completed.checkpoint.contentDigest, sha256(third.catalogBytes));
});

test("signed catalog identity, checkpoint, validity and closed schema remain separate from valid TUF signatures", async t => {
  const f = await fixture(t);
  const initial = await readCatalog(f.options);
  const second = createPublication(f.catalog(2), f.keys);
  f.server.publish(second);
  const accepted = await readCatalog(f.options, initial.checkpoint);
  const cases: readonly { readonly name: string; readonly catalog: CatalogSnapshot; readonly reason: CatalogFailure;
    readonly bytes?: Buffer; readonly previous?: CatalogCheckpoint; readonly now?: () => Date }[] = [
    { name: "wrong authority", catalog: f.catalog(3, { authorityId: "authority.other" }), reason: "wrong-authority" },
    { name: "catalog rollback under newer valid TUF metadata", catalog: f.catalog(1), reason: "catalog-rollback" },
    { name: "same catalog version with different bytes", catalog: f.catalog(2, { releases: [] }), reason: "catalog-equivocation" },
    { name: "foreign checkpoint", catalog: f.catalog(3), reason: "wrong-checkpoint", previous: { ...accepted.checkpoint, authorityId: "authority.other" } },
    { name: "caller clock after catalog expiry", catalog: f.catalog(3), reason: "catalog-not-current", now: () => new Date(Date.parse(f.expires) + 1) },
    { name: "invalid caller clock", catalog: f.catalog(3), reason: "invalid-clock", now: () => new Date(Number.NaN) },
    { name: "unsupported schema", catalog: f.catalog(3), reason: "invalid-catalog", bytes: Buffer.from(canonicalize({ ...f.catalog(3), schemaVersion: 3 })) },
    { name: "duplicate identity", catalog: f.catalog(3, { releases: [initialRelease, initialRelease] }), reason: "invalid-catalog" },
    { name: "publisher reference exceeds artifact bound", catalog: f.catalog(3, { releases: [{ ...initialRelease, publisherId: "p".repeat(193) }] }), reason: "invalid-catalog" },
    { name: "oversized target", catalog: f.catalog(3), reason: "catalog-too-large", bytes: Buffer.alloc(65_537, 32) },
  ];
  for (const [index, item] of cases.entries()) {
    f.server.publish(createPublication(item.catalog, f.keys, { metadataVersion: index + 3, ...(item.bytes ? { catalogBytes: item.bytes } : {}) }));
    await assert.rejects(readCatalog({ ...f.options, now: item.now ?? f.options.now }, item.previous ?? accepted.checkpoint), failure(item.reason), item.name);
  }
  assert.deepEqual(accepted.checkpoint, { authorityId: f.source.authorityId, version: 2, contentDigest: sha256(second.catalogBytes) });
});

test("bootstrap/cache identity failures happen before network and cannot silently recreate trust state", async t => {
  const f = await fixture(t);
  assert.throws(() => bootstrapCatalogCache(f.source, join(f.directory, "bad-cache"), Buffer.from("untrusted")), failure("wrong-bootstrap-root"));
  assert.throws(() => bootstrapCatalogCache(f.source, f.options.metadataDirectory, f.root), failure("cache-already-initialized"));
  await assert.rejects(readCatalog({ ...f.options, source: { ...f.source, authorityId: "authority.other" } }), failure("wrong-cache-authority"));
  assert.equal(f.server.requests.length, 0);
  rmSync(join(f.options.metadataDirectory, "root.json"));
  assert.throws(() => bootstrapCatalogCache(f.source, f.options.metadataDirectory, f.root), failure("cache-already-initialized"));
  await assert.rejects(readCatalog(f.options), failure("trust-verification-failed"));
  assert.equal(f.server.requests.length, 0);
});

test("a pending refresh retains the chosen consumer directories and clock handle", async t => {
  const f = await fixture(t);
  const options = { ...f.options };
  const pending = readCatalog(options);
  options.metadataDirectory = join(f.directory, "unselected-metadata");
  options.targetDirectory = join(f.directory, "unselected-targets");
  options.now = () => new Date(Number.NaN);
  assert.equal((await pending).checkpoint.contentDigest, sha256(f.publication.catalogBytes));
  assert.equal(metadataVersion(f.options.metadataDirectory, "targets"), 1);
});

test("a real signed directory imports without network and preserves root rotation and checkpoint across a fresh process", async t => {
  const f = await fixture(t);
  const firstDirectory = join(f.directory, "bundle-1");
  writeBundle(firstDirectory, f.publication, new Map([[1, f.root]]));
  const originalFetch = globalThis.fetch;
  let networkCalls = 0;
  globalThis.fetch = async () => { networkCalls += 1; throw new Error("Network forbidden during signed bundle import"); };
  try {
    const first = await readCatalogBundle(f.options, firstDirectory);
    assert.equal(first.checkpoint.contentDigest, sha256(f.publication.catalogBytes));
    const keys = createFixtureKeys();
    const nextRoot = createFixtureRoot(2, keys, f.expires, [...f.keys.root.slice(0, 2), ...keys.root.slice(0, 2)]);
    const second = createPublication(f.catalog(2, { releases: [{ ...initialRelease, digest: "sha256:" + "c".repeat(64) }] }), keys);
    const nextDirectory = join(f.directory, "bundle-2");
    writeBundle(nextDirectory, second, new Map([[1, f.root], [2, nextRoot]]));
    const restarted = await childRead(f.options, first.checkpoint, nextDirectory);
    assert.equal(restarted.checkpoint.version, 2);
    assert.equal(restarted.checkpoint.contentDigest, sha256(second.catalogBytes));
    assert.equal(restarted.snapshot.releases[0]?.digest, "sha256:" + "c".repeat(64));
    assert.equal(metadataVersion(f.options.metadataDirectory, "root"), 2);
    assert.equal(metadataVersion(f.options.metadataDirectory, "timestamp"), 2);
    await assert.rejects(readCatalogBundle(f.options, firstDirectory, restarted.checkpoint), failure("trust-verification-failed"));
    assert.equal(metadataVersion(f.options.metadataDirectory, "root"), 2);
    assert.equal(networkCalls, 0);
    assert.equal(f.server.requests.length, 0);
  } finally { globalThis.fetch = originalFetch; }
});

test("offline import rejects expired metadata, missing intermediate roots and changed target bytes without cache fallback", async t => {
  const f = await fixture(t);
  const directory = join(f.directory, "offline");
  writeBundle(directory, f.publication, new Map([[1, f.root]]));
  const first = await readCatalogBundle(f.options, directory);
  await assert.rejects(readCatalogBundle({ ...f.options, now: () => new Date(Date.parse(f.expires)) }, directory, first.checkpoint),
    failure("catalog-not-current"), "Offline payload expiry is strict even when TUF metadata is still current on its own clock");
  const expired = createPublication(f.catalog(2), f.keys, { timestampExpires: new Date(Date.now() - 60_000).toISOString() });
  writeBundle(directory, expired, new Map([[1, f.root]]));
  await assert.rejects(readCatalogBundle(f.options, directory, first.checkpoint), failure("trust-verification-failed", /expired/));
  assert.equal(metadataVersion(f.options.metadataDirectory, "timestamp"), 1);
  const next = createFixtureKeys();
  const root3 = createFixtureRoot(3, next, f.expires, [...f.keys.root.slice(0, 2), ...next.root.slice(0, 2)]);
  writeBundle(directory, createPublication(f.catalog(3), next), new Map([[1, f.root], [3, root3]]));
  await assert.rejects(readCatalogBundle(f.options, directory, first.checkpoint), failure("invalid-bundle"));
  rmSync(join(directory, "metadata", "3.root.json"));
  const valid = createPublication(f.catalog(4), f.keys);
  writeBundle(directory, valid, new Map([[1, f.root]]));
  const target = [...valid.files.keys()].find(path => path.startsWith("/targets/"));
  assert.ok(target);
  const changed = Buffer.from(valid.catalogBytes.toString("utf8").replace(initialRelease.digest, "sha256:" + "d".repeat(64)));
  assert.equal(changed.length, valid.catalogBytes.length);
  writeFileSync(join(directory, target.slice(1)), changed);
  await assert.rejects(readCatalogBundle(f.options, directory, first.checkpoint), failure("trust-verification-failed", /hash/i));
  assert.equal(f.server.requests.length, 0);
});

test("canonical and noncanonical source URLs support connected and offline reads, including one shared base", async t => {
  for (const profile of [
    { name: "canonical shared", noncanonical: false, shared: true },
    { name: "noncanonical distinct", noncanonical: true, shared: false },
    { name: "noncanonical shared", noncanonical: true, shared: true },
  ]) {
    const f = await fixture(t);
    const spelling = (address: string): string => profile.noncanonical
      ? address.replace(/^http:/u, "HTTP:").replace(/\/(metadata|targets)$/u, "/unused/../$1") : address;
    const source = { ...f.source, metadataUrl: spelling(f.source.metadataUrl),
      targetsUrl: spelling(profile.shared ? f.source.metadataUrl : f.source.targetsUrl) };
    if (profile.shared) for (const [path, bytes] of f.publication.files) {
      if (path.startsWith("/targets/")) f.server.files.set(path.replace("/targets/", "/metadata/"), bytes);
    }
    const connected = await readCatalog({ ...f.options, source });
    assert.equal(connected.checkpoint.contentDigest, sha256(f.publication.catalogBytes), profile.name);
    const targetPath = (profile.shared ? "/metadata/" : "/targets/") + connected.checkpoint.contentDigest.slice(7) + ".catalog.json";
    assert.ok(f.server.requests.includes(targetPath), profile.name + " must fetch the selected verified target");
    const directory = join(f.directory, "source-url-bundle");
    writeBundle(directory, f.publication, new Map([[1, f.root]]));
    // A fresh cache forces both metadata and target through the offline transport.
    const options = { ...f.options, source, metadataDirectory: join(f.directory, "offline-metadata"),
      targetDirectory: join(f.directory, "offline-targets") };
    bootstrapCatalogCache(source, options.metadataDirectory, f.root);
    const requests = f.server.requests.length;
    f.server.setUnavailable(true);
    const offline = await readCatalogBundle(options, directory, connected.checkpoint);
    assert.deepEqual(offline, connected, profile.name);
    assert.equal(f.server.requests.length, requests, profile.name + " must not query the unavailable source during offline import");
  }
});
