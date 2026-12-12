import assert from "node:assert/strict";
import { copyFile, mkdir, readFile, realpath } from "node:fs/promises";
import { join, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { canonicalize } from "@tufjs/canonical-json";
import type { CatalogSnapshot } from "@extension-foundation/catalog";
import { runFile, sha256 } from "../artifact/native-tools.ts";
import { installCatalogConsumer } from "./install-consumer.ts";
import { CatalogRepositoryFixture, createFixtureKeys, createFixtureRoot, createPublication } from "./repository-fixture.ts";

const object = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === "object" && !Array.isArray(value);
const sourceRevision = "c5b19ed37bcbe7eacafa34e56173f799e55ecf94";

/** Actual installed old/new readers share the original trust cache and Host checkpoint. */
export async function qualifyCatalogMigration(
  repository: string, temporary: string, current: string,
  pnpm: (args: readonly string[], cwd: string) => Promise<void>,
  compile: (directory: string, files: readonly string[], nodeTypes: boolean) => Promise<void>,
) {
  const vendor = join(repository, "tests/fixtures/packaged-catalog/vendor/schema-1");
  const provenance: unknown = JSON.parse(await readFile(join(vendor, "provenance.json"), "utf8"));
  assert.ok(object(provenance));
  assert.equal(provenance.schemaVersion, 1);
  assert.equal(provenance.profile, "r1-schema-1-catalog-migration");
  assert.equal(provenance.repository, "agent-teams-ai/extension-foundation");
  assert.equal(provenance.sourceRevision, sourceRevision);
  assert.equal(provenance.producerRunId, 48916691445);
  assert.equal(provenance.producerRunAttempt, 1);
  assert.equal(provenance.sourceInputsSha256, "sha256:2c21acfe188d468f1365ab6e7d321684ec6f663b6fd02023da03b2cab7308a68");
  assert.ok(Array.isArray(provenance.archives));
  assert.equal(provenance.archives.length, 2);
  const expected = new Map([
    ["@extension-foundation/catalog", "sha256:f25d4fde13529c9a4c2ea891b301a7b8817c04f958e9eb138fc5e6bc41456243"],
    ["@extension-foundation/node-catalog", "sha256:299e1cc38a0fab11a7474359c71bc2a7362c091e8fd95f031794b13c95f456a1"],
  ]);
  const archives = new Map<string, string>();
  for (const archive of provenance.archives) {
    assert.ok(object(archive) && typeof archive.packageName === "string" && typeof archive.filename === "string");
    assert.ok(expected.has(archive.packageName) && !archives.has(archive.packageName));
    assert.equal(archive.filename, archive.packageName.replace("@extension-foundation/", "extension-foundation-") + "-0.0.0.tgz");
    assert.equal(archive.sha256, expected.get(archive.packageName));
    const path = join(vendor, archive.filename);
    assert.equal(sha256(await readFile(path)), archive.sha256);
    archives.set(archive.packageName, path);
  }
  const legacy = join(temporary, "legacy-node");
  await mkdir(legacy);
  await installCatalogConsumer(repository, legacy, Object.fromEntries(archives), pnpm, false);
  await copyFile(join(repository, "tests/qualification/catalog/migration-consumer.ts"), join(legacy, "migration-consumer.ts"));
  await compile(legacy, ["migration-consumer.ts"], true);

  const state = join(temporary, "migration-state");
  await mkdir(state);
  const metadataDirectory = join(state, "metadata");
  const targetDirectory = join(state, "targets");
  const checkpointFile = join(state, "checkpoint.json");
  const instant = Date.now();
  const keys = createFixtureKeys();
  const expires = new Date(instant + 3_600_000).toISOString();
  const root = createFixtureRoot(1, keys, expires);
  const server = new CatalogRepositoryFixture();
  await server.start();
  try {
    const source = server.descriptor("authority.migration", root);
    server.files.set("/metadata/1.root.json", root);
    const query = { extensionId: "extension.review", namespacePath: ["namespace.tools"] };
    const releases = [{ ...query, publisherId: "publisher/fixture", releaseVersion: "1.0.0",
      repository: "registry.example/review", digest: "sha256:" + "a".repeat(64), status: "active" as const }];
    const snapshot = (version: number): CatalogSnapshot => ({ schemaVersion: 2, authorityId: source.authorityId, version,
      createdAt: new Date(instant - 60_000).toISOString(), expiresAt: expires, releases,
      window: { id: "window.migration", target: "node/fixture", complete: true, plugins: [query] } });
    const legacyBytes = (version: number): Buffer => Buffer.from(canonicalize({ schemaVersion: 1, authorityId: source.authorityId, version,
      createdAt: new Date(instant - 60_000).toISOString(), expiresAt: expires, releases }));
    const initialBytes = legacyBytes(1);
    server.publish(createPublication(snapshot(1), keys, { catalogBytes: initialBytes, metadataVersion: 1 }));
    const processIds: number[] = [];
    const invoke = async (directory: string, bootstrap = false) => {
      const result = await runFile(process.execPath, [join(directory, "output/migration-consumer.js"), JSON.stringify({
        source, metadataDirectory, targetDirectory, checkpointFile, ...(bootstrap ? { bootstrap: [...root] } : {}),
      })], { cwd: directory, timeout: 30_000 });
      const observed: unknown = JSON.parse(result.stdout);
      assert.ok(object(observed) && typeof observed.processId === "number" && Array.isArray(observed.roots));
      assert.equal(observed.roots.length, 2);
      assert.ok(!processIds.includes(observed.processId), "Each migration observation uses a fresh actual process");
      processIds.push(observed.processId);
      for (const entry of observed.roots) {
        assert.equal(typeof entry, "string");
        assert.ok((await realpath(fileURLToPath(entry as string))).startsWith(join(directory, "node_modules") + sep),
          "Both package roots must come from the selected old/new cold installation");
      }
      return observed;
    };
    const metadataVersion = async (): Promise<number> => {
      const value: unknown = JSON.parse(await readFile(join(metadataDirectory, "timestamp.json"), "utf8"));
      assert.ok(object(value) && object(value.signed) && typeof value.signed.version === "number");
      return value.signed.version;
    };
    const initial = await invoke(legacy, true);
    assert.equal(initial.status, "accepted");
    assert.ok(object(initial.facts) && object(initial.facts.snapshot));
    assert.equal(initial.facts.snapshot.schemaVersion, 1);
    const checkpoint1 = { authorityId: source.authorityId, version: 1, contentDigest: sha256(initialBytes) };
    assert.deepEqual(initial.facts.checkpoint, checkpoint1);
    const acceptedBytes1 = await readFile(checkpointFile);
    assert.deepEqual(JSON.parse(acceptedBytes1.toString("utf8")), checkpoint1);
    const authorityBinding = await readFile(join(metadataDirectory, "catalog-authority.json"));
    assert.deepEqual(await readFile(join(metadataDirectory, "root.json")), root);
    assert.equal(await metadataVersion(), 1);

    const sameVersion = createPublication(snapshot(1), keys, { metadataVersion: 2 });
    server.publish(sameVersion);
    const equivocation = await invoke(current);
    assert.equal(equivocation.status, "refused");
    assert.equal(equivocation.reason, "catalog-equivocation");
    assert.deepEqual(await readFile(checkpointFile), acceptedBytes1);
    assert.equal(await metadataVersion(), 2, "New TUF metadata cannot reset the catalog checkpoint coordinate");

    const next = createPublication(snapshot(2), keys, { metadataVersion: 3 });
    server.publish(next);
    const migrated = await invoke(current);
    assert.equal(migrated.status, "accepted");
    assert.ok(object(migrated.facts) && object(migrated.facts.snapshot));
    assert.equal(migrated.facts.snapshot.schemaVersion, 2);
    assert.deepEqual(migrated.facts.snapshot.window, { id: "window.migration", target: "node/fixture", complete: true, plugins: [query] });
    const checkpoint2 = { authorityId: source.authorityId, version: 2, contentDigest: sha256(next.catalogBytes) };
    assert.deepEqual(migrated.facts.checkpoint, checkpoint2);
    const acceptedBytes2 = await readFile(checkpointFile);
    assert.deepEqual(JSON.parse(acceptedBytes2.toString("utf8")), checkpoint2);
    assert.equal(await metadataVersion(), 3);

    const oldReader = await invoke(legacy);
    assert.equal(oldReader.status, "refused");
    assert.equal(oldReader.reason, "invalid-catalog");
    assert.deepEqual(await readFile(checkpointFile), acceptedBytes2);
    assert.equal(await metadataVersion(), 3);
    const obsoleteBytes = legacyBytes(3);
    server.publish(createPublication(snapshot(3), keys, { catalogBytes: obsoleteBytes, metadataVersion: 4 }));
    const newReader = await invoke(current);
    assert.equal(newReader.status, "refused");
    assert.equal(newReader.reason, "invalid-catalog");
    assert.deepEqual(await readFile(checkpointFile), acceptedBytes2);
    assert.equal(await metadataVersion(), 4);
    assert.deepEqual(await readFile(join(metadataDirectory, "root.json")), root);
    assert.deepEqual(await readFile(join(metadataDirectory, "catalog-authority.json")), authorityBinding);
    for (const bytes of [initialBytes, sameVersion.catalogBytes, next.catalogBytes, obsoleteBytes]) {
      assert.ok(server.requests.includes("/targets/" + sha256(bytes).slice(7) + ".catalog.json"), "Each distinct signed payload reaches the actual reader");
    }
    return { profile: "schema-1-to-schema-2", sourceRevision, legacyArchives: [...expected].map(([packageName, digest]) => ({ packageName, sha256: digest })),
      initialCheckpoint: checkpoint1, migratedCheckpoint: checkpoint2, sameVersionRefusal: equivocation.reason,
      oldReaderRefusal: oldReader.reason, newReaderRefusal: newReader.reason, finalMetadataVersion: 4,
      originalBootstrapPreserved: true, actualCheckpointPreserved: true, processIds };
  } finally { await server.close(); }
}
