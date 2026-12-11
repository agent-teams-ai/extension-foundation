import assert from "node:assert/strict";
import { copyFile, mkdir, readFile, readdir, realpath, symlink, writeFile } from "node:fs/promises";
import { isAbsolute, join, sep } from "node:path";
import { arch, env, execPath, platform } from "node:process";
import { fileURLToPath } from "node:url";
import type { CatalogSnapshot } from "@extension-foundation/catalog";
import type { JoinedInputs } from "../../fixtures/packaged-artifact/catalog-joined-consumer.ts";
import { CatalogRepositoryFixture, createFixtureKeys, createFixtureRoot, createPublication } from "../catalog/repository-fixture.ts";
import type { createRegistryFixture } from "./registry-fixture.ts";
import { installConsumer } from "./install-consumer.ts";
import { runFile, selectedTools, sha256 } from "./native-tools.ts";

const object = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

/** TEST composition: all mechanisms are installed; catalog/planning never grant Host authority. */
export async function qualifyCatalogArtifact(
  repository: string, temporary: string,
  registry: Awaited<ReturnType<typeof createRegistryFixture>>,
  tools: Awaited<ReturnType<typeof selectedTools>>, originalSource: string, archive: string, typesVersion: string,
  pnpm: (args: readonly string[], cwd: string) => Promise<void>,
) {
  const owned = join(temporary, "catalog-artifact");
  const directory = join(owned, "consumer");
  const archives = join(owned, "archives");
  await mkdir(directory, { recursive: true });
  await mkdir(archives);
  const retained = env.EF_CATALOG_INPUT_ARCHIVE_DIR ?? env.EF_QUALIFICATION_ARTIFACT_DIR;
  const extraArchives: Record<string, string> = {};
  for (const name of ["catalog", "node-catalog", "artifact-planner"]) {
    const archiveName = "extension-foundation-" + name + "-0.0.0.tgz";
    if (retained === undefined) await pnpm(["--dir", "packages/" + name, "pack", "--pack-destination", archives], repository);
    else {
      assert.ok(isAbsolute(retained));
      await copyFile(join(retained, archiveName), join(archives, archiveName));
    }
    extraArchives["@extension-foundation/" + name] = join(archives, archiveName);
  }
  await installConsumer(repository, directory, archive, typesVersion, join(owned, "metadata-cache"), pnpm, extraArchives);
  for (const name of ["consumer.ts", "catalog-joined-consumer.ts"]) {
    await copyFile(join(repository, "tests/fixtures/packaged-artifact", name), join(directory, name));
  }
  await writeFile(join(directory, "tsconfig.json"), JSON.stringify({ compilerOptions: {
    target: "ES2024", module: "NodeNext", moduleResolution: "NodeNext", lib: ["ES2024", "DOM"], types: ["node"],
    strict: true, noUncheckedIndexedAccess: true, exactOptionalPropertyTypes: true,
    skipLibCheck: false, noEmitOnError: true, declaration: true, outDir: "output",
  }, files: ["consumer.ts", "catalog-joined-consumer.ts"] }, null, 2));
  const compile = await runFile(execPath, [join(repository, "node_modules/typescript/bin/tsc"),
    "--project", "tsconfig.json", "--listFiles", "--pretty", "false"], { cwd: directory, timeout: 60_000 });
  const files = compile.stdout.trim().split(/\r?\n/u);
  for (const name of ["catalog", "node-catalog", "artifact-planner", "node-artifact"]) {
    assert.ok(files.some(file => file.includes("@extension-foundation") && file.includes(name) && file.endsWith("index.d.ts")));
    assert.ok(files.every(file => !file.includes(sep + "packages" + sep + name + sep + "src" + sep)));
  }
  // The preceding capture test intentionally changes its stored blob. This
  // distinct closure owns its signed planner metadata and untouched module.
  const query = { extensionId: "extension.review", namespacePath: ["namespace.tools"] };
  const releaseVersion = "1.0.0";
  const releaseManifest = JSON.stringify({ publisher: "publisher/fixture", id: query.extensionId, version: releaseVersion,
    target: `node/${platform}/${arch}`, requires: [], host: [], peers: [], optional: [], provides: [],
    extensions: [{ point: "document/export", revision: 3, operation: "add" }], permissions: [] });
  const moduleSource = originalSource + "\n// Independently catalog/planner-qualified closure.\n";
  const artifact = await registry.publish("catalog-qualified", moduleSource, {}, undefined, '{"prefix":"Published"}', releaseManifest);
  const stagingRoot = join(owned, "staging");
  const symlinkStagingRoot = join(owned, "staging-alias");
  await mkdir(stagingRoot);
  await symlink(stagingRoot, symlinkStagingRoot, "dir");
  const artifactInputs = { tools: { oras: tools.oras, cosign: tools.cosign }, stagingRoot, symlinkStagingRoot,
    originalModuleBlob: await registry.moduleBlob(artifact), expectedModuleBytes: [...Buffer.from(moduleSource)], good: artifact, failures: [] };
  const keys = createFixtureKeys();
  const instant = Date.now();
  const root = createFixtureRoot(1, keys, new Date(instant + 86_400_000).toISOString());
  const catalogRepository = new CatalogRepositoryFixture();
  await catalogRepository.start();
  try {
    const source = catalogRepository.descriptor("authority.fixture", root);
    const snapshot: CatalogSnapshot = {
      schemaVersion: 1, authorityId: source.authorityId, version: 1,
      createdAt: new Date(instant - 60_000).toISOString(), expiresAt: new Date(instant + 3_600_000).toISOString(),
      releases: [{ ...query, publisherId: artifact.trustedPublisher.id, releaseVersion,
        repository: artifact.repository, digest: artifact.digest, status: "active" }],
    };
    const publication = createPublication(snapshot, keys);
    const publish = (selected: ReturnType<typeof createPublication>): void => {
      catalogRepository.files.clear();
      catalogRepository.files.set("/metadata/1.root.json", root);
      catalogRepository.publish(selected);
    };
    const observe = async (name: string, policy?: string) => {
      const input: JoinedInputs = {
        source: name === "wrong-bootstrap" ? { ...source, bootstrapRootDigest: "sha256:" + "0".repeat(64) } : source,
        query, bootstrap: [...root], metadataDirectory: join(owned, name, "metadata"), targetDirectory: join(owned, name, "targets"),
        artifact: artifactInputs, ...(policy === undefined ? {} : { policy }),
      };
      await writeFile(join(directory, "input.json"), JSON.stringify(input));
      const execution = await runFile(execPath, ["--input-type=module", "-e",
        'import { readFile } from "node:fs/promises"; import { observe } from "./output/catalog-joined-consumer.js"; console.log(JSON.stringify(await observe(JSON.parse(await readFile("input.json", "utf8")))));'],
      { cwd: directory, timeout: 120_000 });
      const result: unknown = JSON.parse(execution.stdout);
      assert.ok(object(result));
      return result;
    };
    const refusals: Record<string, unknown>[] = [];
    for (const name of ["tampered-target", "expired-timestamp", "wrong-authority", "wrong-bootstrap"] as const) {
      publish(name === "expired-timestamp"
        ? createPublication(snapshot, keys, { timestampExpires: new Date(instant - 60_000).toISOString() })
        : name === "wrong-authority" ? createPublication({ ...snapshot, authorityId: "authority.other" }, keys) : publication);
      if (name === "tampered-target") {
        const changed = Buffer.from(publication.catalogBytes.toString("utf8").replace('"active"', '"yanked"'));
        assert.equal(changed.length, publication.catalogBytes.length);
        assert.notEqual(sha256(changed), sha256(publication.catalogBytes));
        catalogRepository.files.set("/targets/" + sha256(publication.catalogBytes).slice(7) + ".catalog.json", changed);
      }
      const reason = name === "wrong-authority" ? "wrong-authority" : name === "wrong-bootstrap" ? "wrong-bootstrap-root" : "trust-verification-failed";
      const result = await observe(name);
      assert.deepEqual(result, { status: "refused", phase: "catalog", reason, artifactDelegations: 0, evaluations: 0, effects: 0 });
      refusals.push({ name, ...result });
    }
    publish(publication);
    const unsupported = await observe("unknown-policy", "unknown-policy");
    assert.deepEqual(unsupported, { status: "refused", phase: "planner", reason: "unsupported-policy", artifactDelegations: 1, evaluations: 0, effects: 0 });
    refusals.push({ name: "unknown-policy", ...unsupported });
    const observed = await observe("accepted");
    assert.equal(observed.status, "used");
    assert.equal(observed.catalogDigest, sha256(publication.catalogBytes));
    assert.equal(observed.plannerPolicy, "extension.artifact-planning/v1");
    assert.deepEqual(observed.plannedEntries, [{ publisher: artifact.trustedPublisher.id, id: query.extensionId,
      version: releaseVersion, target: artifact.expected.target, digest: artifact.digest }]);
    assert.ok(object(observed.result));
    assert.deepEqual(observed.result.result, [{ title: "Early Work", slug: "early-work" }, { title: "Second Edition", slug: "second-edition" }]);
    assert.equal(observed.result.admissionRefusalEvaluations, 0);
    assert.equal(observed.result.admissionRefusalEffects, 0);
    assert.equal(observed.result.totalEvaluations, 3);
    assert.equal(observed.result.totalEffects, 2);
    assert.equal(observed.result.authorityCalls, 3);
    assert.ok(Array.isArray(observed.roots) && observed.roots.length === 4);
    for (const value of observed.roots) {
      assert.equal(typeof value, "string");
      const entry = await realpath(fileURLToPath(value as string));
      assert.ok(entry.startsWith(join(directory, "node_modules") + sep));
    }
    assert.deepEqual(await readdir(stagingRoot), []);
    return { authorityId: source.authorityId, catalogTargetDigest: observed.catalogDigest, plannerPolicy: observed.plannerPolicy,
      artifactDigest: artifact.digest, publisherKeyDigest: artifact.trustedPublisher.keyDigest, refusals,
      installedPublicPackages: observed.roots, usefulEffects: observed.result.totalEffects };
  } finally { await catalogRepository.close(); }
}
