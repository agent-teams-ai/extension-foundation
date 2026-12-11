import assert from "node:assert/strict";
import { mkdir, readdir, symlink, writeFile } from "node:fs/promises";
import { join, sep } from "node:path";
import { execPath } from "node:process";
import { createCatalogRouter } from "../catalog/authority.ts";
import { CatalogRefusal, type CatalogSnapshot } from "../catalog/contracts.ts";
import { CatalogRepositoryFixture, createFixtureKeys, createFixtureRoot, createPublication } from "../catalog/repository-fixture.ts";
import { bootstrapCatalogCache, readCatalog, resolveCatalogRelease } from "../catalog/tuf-source.ts";
import type { createRegistryFixture } from "./registry-fixture.ts";
import { runFile, selectedTools, sha256 } from "./native-tools.ts";

const object = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

/** TEST composition: catalog discovery never grants artifact or receiver authority. */
export async function qualifyCatalogArtifact(
  repository: string, temporary: string, directory: string,
  registry: Awaited<ReturnType<typeof createRegistryFixture>>,
  tools: Awaited<ReturnType<typeof selectedTools>>, originalSource: string,
) {
  const owned = join(temporary, "catalog-artifact");
  await mkdir(owned);
  // The preceding capture test intentionally replaces its own stored blob.
  // Publish a distinct closure so this qualification has an untouched source.
  const moduleSource = originalSource + "\n// Independently catalog-qualified closure.\n";
  const artifact = await registry.publish("catalog-qualified", moduleSource);
  const keys = createFixtureKeys();
  const instant = Date.now();
  const root = createFixtureRoot(1, keys, new Date(instant + 86_400_000).toISOString());
  const catalogRepository = new CatalogRepositoryFixture();
  await catalogRepository.start();
  try {
    const source = catalogRepository.descriptor("authority.fixture", root);
    const query = { extensionId: "extension.review", namespacePath: ["namespace.tools"] };
    const snapshot: CatalogSnapshot = {
      schemaVersion: 1, authorityId: source.authorityId, version: 1,
      createdAt: new Date(instant - 60_000).toISOString(),
      expiresAt: new Date(instant + 3_600_000).toISOString(),
      releases: [{
        ...query, publisherId: artifact.trustedPublisher.id, releaseVersion: "1.0.0",
        repository: artifact.repository, digest: artifact.digest, status: "active",
      }],
    };
    const router = createCatalogRouter({
      sources: [source], exact: [{ extensionId: query.extensionId, authorityId: source.authorityId }], namespaces: [],
    });
    const publication = createPublication(snapshot, keys);
    const publish = (selected: ReturnType<typeof createPublication>): void => {
      catalogRepository.files.clear();
      catalogRepository.files.set("/metadata/1.root.json", root);
      catalogRepository.publish(selected);
    };
    const resolve = async (name: string) => {
      // Every control starts with fresh state: a valid cached target must not
      // conceal a deliberate transport substitution in this particular test.
      const metadataDirectory = join(owned, name, "metadata");
      const targetDirectory = join(owned, name, "targets");
      bootstrapCatalogCache(source, metadataDirectory, root);
      return resolveCatalogRelease(router, query, selectedSource => readCatalog({
        source: selectedSource, metadataDirectory, targetDirectory, now: () => new Date(),
      }));
    };
    const refusals: { name: string; reason: string; artifactDelegations: number }[] = [];
    for (const name of ["tampered-target", "expired-timestamp", "wrong-authority"] as const) {
      publish(name === "expired-timestamp"
        ? createPublication(snapshot, keys, { timestampExpires: new Date(instant - 60_000).toISOString() })
        : name === "wrong-authority" ? createPublication({ ...snapshot, authorityId: "authority.other" }, keys) : publication);
      if (name === "tampered-target") {
        const changed = Buffer.from(publication.catalogBytes.toString("utf8").replace('"active"', '"yanked"'));
        assert.equal(changed.length, publication.catalogBytes.length);
        assert.notEqual(sha256(changed), sha256(publication.catalogBytes));
        catalogRepository.files.set("/targets/" + sha256(publication.catalogBytes).slice(7) + ".catalog.json", changed);
      }
      let artifactDelegations = 0;
      const reason = name === "wrong-authority" ? "wrong-authority" : "trust-verification-failed";
      await assert.rejects(async () => {
        await resolve(name);
        artifactDelegations++;
      }, (error: unknown) => error instanceof CatalogRefusal && error.reason === reason, name);
      assert.equal(artifactDelegations, 0, "Untrusted discovery cannot reach artifact verification or evaluation");
      refusals.push({ name, reason, artifactDelegations });
    }

    publish(publication);
    const selected = await resolve("accepted");
    assert.equal(selected.facts.checkpoint.contentDigest, sha256(publication.catalogBytes));
    assert.equal(selected.release.repository, artifact.repository);
    assert.equal(selected.release.digest, artifact.digest);
    assert.equal(selected.release.publisherId, artifact.trustedPublisher.id,
      "The Host's independently configured publisher key must match the selected discovery identity");
    const good = { ...artifact, repository: selected.release.repository, digest: selected.release.digest };
    const stagingRoot = join(owned, "staging");
    const symlinkStagingRoot = join(owned, "staging-alias");
    await mkdir(stagingRoot);
    await symlink(stagingRoot, symlinkStagingRoot, "dir");
    const inputs = { tools: { oras: tools.oras, cosign: tools.cosign }, stagingRoot, symlinkStagingRoot,
      originalModuleBlob: await registry.moduleBlob(artifact), expectedModuleBytes: [...Buffer.from(moduleSource)],
      good, failures: [] };
    await writeFile(join(directory, "catalog-inputs.ts"),
      'import type { FixtureInputs } from "./consumer.js";\nexport const inputs = '
      + JSON.stringify(inputs, null, 2) + " satisfies FixtureInputs;\n");
    await writeFile(join(directory, "catalog-tsconfig.json"), JSON.stringify({
      extends: "./tsconfig.json", compilerOptions: { outDir: "catalog-output" }, files: ["consumer.ts", "catalog-inputs.ts"],
    }, null, 2));
    const compile = await runFile(execPath, [join(repository, "node_modules", "typescript", "bin", "tsc"),
      "--project", "catalog-tsconfig.json", "--listFiles", "--pretty", "false"],
    { cwd: directory, timeout: 60_000, maxBuffer: 4 * 1024 * 1024 });
    const files = compile.stdout.trim().split(/\r?\n/u);
    assert.ok(files.includes(join(directory, "consumer.ts")) && files.includes(join(directory, "catalog-inputs.ts")));
    assert.ok(files.some(file => file.includes("@extension-foundation") && file.endsWith("index.d.ts")));
    assert.ok(files.every(file => !file.includes(sep + "packages" + sep + "node-artifact" + sep + "src" + sep)));
    const execution = await runFile(execPath, ["--input-type=module", "-e",
      'import { observe } from "./catalog-output/consumer.js"; import { inputs } from "./catalog-output/catalog-inputs.js"; console.log(JSON.stringify(await observe(inputs)));'],
    { cwd: directory, timeout: 120_000, maxBuffer: 1024 * 1024 });
    const observed: unknown = JSON.parse(execution.stdout);
    assert.ok(object(observed));
    assert.deepEqual(observed.result, [{ title: "Early Work", slug: "early-work" }, { title: "Second Edition", slug: "second-edition" }]);
    assert.equal(observed.admissionRefusalEvaluations, 0);
    assert.equal(observed.admissionRefusalEffects, 0);
    assert.equal(observed.totalEvaluations, 3);
    assert.equal(observed.totalEffects, 2);
    assert.equal(observed.authorityCalls, 3);
    assert.deepEqual(await readdir(stagingRoot), []);
    return { authorityId: source.authorityId, catalogTargetDigest: selected.facts.checkpoint.contentDigest,
      artifactDigest: artifact.digest, publisherKeyDigest: artifact.trustedPublisher.keyDigest, refusals,
      installedPublicPackage: observed.resolved, usefulEffects: observed.totalEffects };
  } finally {
    await catalogRepository.close();
  }
}
