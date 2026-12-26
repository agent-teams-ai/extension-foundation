import assert from "node:assert/strict";
import { copyFile, mkdir, readFile, readdir, realpath, writeFile } from "node:fs/promises";
import { isAbsolute, join, sep } from "node:path";
import { arch, env, execPath, platform } from "node:process";
import { fileURLToPath } from "node:url";
import type { CatalogRelease, CatalogSnapshot } from "@extension-foundation/catalog";
import type { JoinedInputs } from "../../fixtures/packaged-artifact/catalog-joined-consumer.ts";
import { CatalogRepositoryFixture, createFixtureKeys, createFixtureRoot, createPublication } from "../catalog/repository-fixture.ts";
import type { createRegistryFixture, SignedFixture } from "./registry-fixture.ts";
import { installConsumer } from "./install-consumer.ts";
import { runFile, selectedTools, sha256 } from "./native-tools.ts";
import { qualifiedArchiveName } from "../../../architecture/checks/plugin-qualification/qualification-profile.ts";
import { publishedPackArguments } from "../../../architecture/checks/plugin-qualification/core-peer.ts";

type Registry = Awaited<ReturnType<typeof createRegistryFixture>>;
interface PublishedModule { readonly id: string; readonly version: string; readonly artifact: SignedFixture }
const object = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);
const scope = "example/catalog-diamond";
const namespacePath = ["namespace.tools"];
const target = "node/" + platform + "/" + arch;

/** Actual signed modules, with an inert release manifest in each verified closure. */
async function publishModule(registry: Registry, name: string, id: string, version: string,
  dependencyRange: string | undefined, amount: number, manifestId = id): Promise<PublishedModule> {
  const source = "globalThis.efCatalogWitness.evaluations.push(" + JSON.stringify(id + "@" + version) + ");\n" +
    (id === "extension.d"
      ? "export const version = " + JSON.stringify(version) + ";\n" +
        "export function total(units) { globalThis.efCatalogWitness.dependencyCalls.push({ version, units }); return units * " + amount + "; }\n"
      : "export function create(dependency) { return { dependency, quote(units, receive) {\n" +
        "  const quote = { issuer: " + JSON.stringify(id) + ", units, credits: dependency.total(units) + " + amount + ", tariffVersion: dependency.version };\n" +
        "  const accepted = receive(quote); if (accepted === true) globalThis.efCatalogWitness.effects++;\n" +
        "  return { quote, accepted };\n} }; }\n");
  const manifest = JSON.stringify({ publisher: "publisher/fixture", id: manifestId, version, target,
    requires: dependencyRange === undefined ? [] : [{ id: "extension.d", range: dependencyRange }],
    host: [], peers: [], optional: [], provides: [],
    pointOffers: [], pointRequirements: id === "extension.d" ? [] : [{ contributionId: "catalog/quote", owner: { kind: "host" }, point: "catalog/quote", revision: 1, operation: "add", dataContract: "catalog/quote-options", dataRevision: 1, optional: false }], permissions: [] });
  const published = await registry.publish(name, source, {
    "dev.extension-foundation.scope": scope, "dev.extension-foundation.contract": "catalog/diamond",
    "dev.extension-foundation.revision": "1", "dev.extension-foundation.loader": "catalog-diamond-v1",
  }, undefined, "{}", manifest);
  return { id, version, artifact: { ...published, expected: { ...published.expected, scope,
    contract: "catalog/diamond", revision: 1, loader: "catalog-diamond-v1" } } };
}

const releaseRow = (value: PublishedModule): CatalogRelease => ({
  extensionId: value.id, namespacePath, publisherId: value.artifact.trustedPublisher.id,
  releaseVersion: value.version, repository: value.artifact.repository, digest: value.artifact.digest, status: "active",
});
const lockEntry = (value: PublishedModule) => ({ publisher: value.artifact.trustedPublisher.id, id: value.id,
  version: value.version, target, digest: value.artifact.digest });

/** TEST composition: all mechanisms are installed; catalog/planning never grant Host authority. */
export async function qualifyCatalogArtifact(
  repository: string, temporary: string, registry: Registry,
  tools: Awaited<ReturnType<typeof selectedTools>>, _originalSource: string, archive: string, typesVersion: string,
  pnpm: (args: readonly string[], cwd: string) => Promise<void>,
) {
  const owned = join(temporary, "catalog-artifact");
  const directory = join(owned, "consumer");
  const archives = join(owned, "archives");
  await mkdir(directory, { recursive: true });
  await mkdir(archives);
  const retained = env.EF_CATALOG_INPUT_ARCHIVE_DIR ?? env.EF_QUALIFICATION_ARTIFACT_DIR;
  const extraArchives: Record<string, string> = {};
  for (const name of ["core", "catalog", "node-catalog", "artifact-planner"]) {
    const archiveName = qualifiedArchiveName(`packages/${name}`);
    if (retained === undefined) await pnpm(["--dir", "packages/" + name, "pack", "--pack-destination", archives,
      ...publishedPackArguments], repository);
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
  for (const name of ["core", "catalog", "node-catalog", "artifact-planner", "node-artifact"]) {
    assert.ok(files.some(file => file.includes("@extension-foundation" + sep + name + sep) && file.endsWith("index.d.ts")));
    assert.ok(files.every(file => !file.includes(sep + "packages" + sep + name + sep + "src" + sep)));
  }

  const a2 = await publishModule(registry, "diamond-a2", "extension.a", "2.0.0", "^2", 3);
  const a1 = await publishModule(registry, "diamond-a1", "extension.a", "1.0.0", "^1", 3);
  const b1 = await publishModule(registry, "diamond-b1", "extension.b", "1.0.0", "^1", 5);
  const d2 = await publishModule(registry, "diamond-d2", "extension.d", "2.0.0", undefined, 11);
  const d1 = await publishModule(registry, "diamond-d1", "extension.d", "1.0.0", undefined, 7);
  const modules = [a2, a1, b1, d2, d1];
  const mismatchedA2 = await publishModule(registry, "diamond-mismatched-a2", "extension.a", "2.0.0", "^2", 3, "extension.other");
  assert.equal(new Set(modules.map(value => value.artifact.digest)).size, 5);
  const stagingRoot = join(owned, "staging");
  await mkdir(stagingRoot);
  const keys = createFixtureKeys();
  const instant = Date.now();
  const root = createFixtureRoot(1, keys, new Date(instant + 86_400_000).toISOString());
  const catalogRepository = new CatalogRepositoryFixture();
  await catalogRepository.start();
  try {
    const source = catalogRepository.descriptor("authority.fixture", root);
    const coverage = ["extension.a", "extension.b", "extension.d"].map(extensionId => ({ extensionId, namespacePath }));
    const snapshot: CatalogSnapshot = {
      schemaVersion: 2, authorityId: source.authorityId, version: 1,
      createdAt: new Date(instant - 60_000).toISOString(), expiresAt: new Date(instant + 3_600_000).toISOString(),
      window: { id: "window.catalog-diamond", target, complete: true, plugins: coverage },
      releases: modules.map(releaseRow),
    };
    const publish = (selected: ReturnType<typeof createPublication>): void => {
      catalogRepository.files.clear();
      catalogRepository.files.set("/metadata/1.root.json", root);
      catalogRepository.publish(selected);
    };
    const observe = async (name: string, overrides: Partial<JoinedInputs> = {}) => {
      const input: JoinedInputs = {
        source, query: { extensionId: "extension.a", namespacePath, target },
        bootstrap: [...root], metadataDirectory: join(owned, name, "metadata"), targetDirectory: join(owned, name, "targets"),
        tools: { oras: tools.oras, cosign: tools.cosign }, stagingRoot, scope,
        artifacts: modules.map(value => value.artifact),
        roots: [{ id: "extension.a", range: "*" }, { id: "extension.b", range: "1.0.0" }], ...overrides,
      };
      await writeFile(join(directory, "input.json"), JSON.stringify(input));
      const execution = await runFile(execPath, ["--input-type=module", "-e",
        'import { readFile } from "node:fs/promises"; import { observe } from "./output/catalog-joined-consumer.js"; console.log(JSON.stringify(await observe(JSON.parse(await readFile("input.json", "utf8")))));'],
      { cwd: directory, timeout: 120_000, maxBuffer: 1024 * 1024 });
      const result: unknown = JSON.parse(execution.stdout);
      assert.ok(object(result));
      assert.deepEqual(await readdir(stagingRoot), []);
      return result;
    };
    const refusals: Record<string, unknown>[] = [];
    const refuse = async (name: string, expected: {
      readonly phase: "catalog" | "capture" | "planner"; readonly reason: string; readonly delegations: number;
      readonly snapshot?: CatalogSnapshot; readonly input?: Partial<JoinedInputs>; readonly captures?: number;
      readonly publication?: ReturnType<typeof createPublication>; readonly tamper?: boolean; readonly reads?: readonly string[];
    }) => {
      const selected = expected.snapshot ?? snapshot;
      const publication = expected.publication ?? createPublication(selected, keys);
      publish(publication);
      if (expected.tamper === true) {
        const changed = Buffer.from(publication.catalogBytes.toString("utf8").replace('"active"', '"yanked"'));
        assert.equal(changed.length, publication.catalogBytes.length);
        assert.notEqual(sha256(changed), sha256(publication.catalogBytes));
        catalogRepository.files.set("/targets/" + sha256(publication.catalogBytes).slice(7) + ".catalog.json", changed);
      }
      const result = await observe(name, expected.input);
      assert.equal(result.status, "refused", name);
      assert.equal(result.phase, expected.phase, name);
      assert.equal(result.reason, expected.reason, name);
      assert.equal(result.artifactDelegations, expected.delegations, name);
      assert.equal(result.plannerCalls, expected.phase === "planner" ? 1 : 0, name);
      assert.deepEqual(result.catalogReads, expected.reads ?? [source.authorityId], name);
      assert.deepEqual(result.evaluated, [], name);
      assert.deepEqual(result.dependencyCalls, [], name);
      assert.equal(result.evaluations, 0, name);
      assert.equal(result.effects, 0, name);
      assert.ok(Array.isArray(result.captures));
      assert.equal(result.captures.length, expected.captures ?? expected.delegations, name);
      assert.deepEqual(result.projection, expected.phase === "planner" ? {
        snapshot: sha256(publication.catalogBytes), window: selected.window.id, target: selected.window.target,
        complete: selected.window.complete, plugins: selected.window.plugins.map(query => query.extensionId), scope,
      } : null, name);
      refusals.push({ name, ...result });
      return result;
    };

    await refuse("tampered-target", { phase: "catalog", reason: "trust-verification-failed", delegations: 0, tamper: true });
    await refuse("expired-timestamp", { phase: "catalog", reason: "trust-verification-failed", delegations: 0,
      publication: createPublication(snapshot, keys, { timestampExpires: new Date(instant - 60_000).toISOString() }) });
    await refuse("wrong-authority", { phase: "catalog", reason: "wrong-authority", delegations: 0,
      snapshot: { ...snapshot, authorityId: "authority.other" } });
    await refuse("wrong-bootstrap", { phase: "catalog", reason: "wrong-bootstrap-root", delegations: 0, reads: [],
      input: { source: { ...source, bootstrapRootDigest: "sha256:" + "0".repeat(64) } } });
    await refuse("incomplete-window", { phase: "catalog", reason: "input-incomplete", delegations: 0,
      snapshot: { ...snapshot, window: { ...snapshot.window, complete: false } } });
    await refuse("wrong-namespace", { phase: "catalog", reason: "wrong-namespace", delegations: 0,
      input: { query: { extensionId: "extension.a", namespacePath: ["namespace.other"], target } } });
    await refuse("wrong-target", { phase: "catalog", reason: "wrong-target", delegations: 0,
      snapshot: { ...snapshot, window: { ...snapshot.window, target: "node/other/target" } } });
    await refuse("missing-anchor", { phase: "catalog", reason: "input-incomplete", delegations: 0,
      snapshot: { ...snapshot, window: { ...snapshot.window, plugins: coverage.slice(1) },
        releases: snapshot.releases.filter(row => row.extensionId !== "extension.a") } });
    await refuse("duplicate-release", { phase: "catalog", reason: "invalid-catalog", delegations: 0,
      snapshot: { ...snapshot, releases: [...snapshot.releases, releaseRow(a2)] } });
    await refuse("duplicate-coverage", { phase: "catalog", reason: "invalid-catalog", delegations: 0,
      snapshot: { ...snapshot, window: { ...snapshot.window, plugins: [...coverage, { extensionId: "extension.a", namespacePath }] } } });
    await refuse("foreign-covered-authority", { phase: "catalog", reason: "wrong-authority", delegations: 0,
      input: { foreignAuthorityFor: "extension.d" } });

    const withoutDependency = [a2, a1, b1];
    const emptyDependency: CatalogSnapshot = { ...snapshot, releases: withoutDependency.map(releaseRow) };
    await refuse("foreign-empty-authority", { phase: "catalog", reason: "wrong-authority", delegations: 0,
      snapshot: emptyDependency, input: { foreignAuthorityFor: "extension.d" } });
    await refuse("missing-unselected-a2", { phase: "capture", reason: "input-incomplete", delegations: 4,
      input: { artifacts: [a1, b1, d2, d1].map(value => value.artifact) } });
    await refuse("mismatched-unselected-a2", { phase: "capture", reason: "artifact-metadata-mismatch", delegations: 5,
      snapshot: { ...snapshot, releases: [mismatchedA2, a1, b1, d2, d1].map(releaseRow) },
      input: { artifacts: [mismatchedA2, a1, b1, d2, d1].map(value => value.artifact) } });
    await refuse("duplicate-capture", { phase: "capture", reason: "artifact-metadata-mismatch", delegations: 6,
      input: { artifacts: [...modules, a2].map(value => value.artifact) } });
    await refuse("extra-capture", { phase: "capture", reason: "artifact-metadata-mismatch", delegations: 5,
      snapshot: { ...snapshot, releases: [a1, b1, d2, d1].map(releaseRow) } });
    await refuse("wrong-host-scope", { phase: "capture", reason: "artifact.identity", delegations: 1, captures: 0,
      input: { scope: "example/other" } });
    await refuse("unselected-acquisition-failure", { phase: "capture", reason: "artifact.signature", delegations: 1, captures: 0,
      input: { artifacts: [{ ...a2.artifact, signatureBytes: [0, ...a2.artifact.signatureBytes.slice(1)] },
        ...[a1, b1, d2, d1].map(value => value.artifact)] } });

    await refuse("uncovered-dependency", { phase: "planner", reason: "input-incomplete", delegations: 3,
      snapshot: { ...emptyDependency, window: { ...emptyDependency.window, plugins: coverage.slice(0, 2) } },
      input: { artifacts: withoutDependency.map(value => value.artifact) } });
    await refuse("covered-empty-dependency", { phase: "planner", reason: "unsatisfiable", delegations: 3,
      snapshot: emptyDependency, input: { artifacts: withoutDependency.map(value => value.artifact) } });
    await refuse("conflicting-roots", { phase: "planner", reason: "unsatisfiable", delegations: 5,
      input: { roots: [{ id: "extension.a", range: "2.0.0" }, { id: "extension.b", range: "1.0.0" }] } });
    await refuse("unknown-policy", { phase: "planner", reason: "unsupported-policy", delegations: 5, input: { policy: "unknown-policy" } });
    await refuse("turn-budget", { phase: "planner", reason: "budget-exhausted", delegations: 5, input: { turns: 0 } });
    const revoked = await refuse("moderated-empty-dependency", { phase: "planner", reason: "unsatisfiable", delegations: 3,
      snapshot: { ...snapshot, releases: snapshot.releases.map(row => row.extensionId !== "extension.d" ? row
        : { ...row, status: row.releaseVersion === "1.0.0" ? "revoked" : "quarantined" }) },
      input: { artifacts: withoutDependency.map(value => value.artifact) } });
    assert.deepEqual(revoked.exclusions, [
      { id: "extension.d", version: "2.0.0", reason: "release-quarantined" },
      { id: "extension.d", version: "1.0.0", reason: "release-revoked" },
    ]);

    const expectedLedger = [
      { issuer: "extension.a", units: 2, credits: 17, tariffVersion: "1.0.0" },
      { issuer: "extension.b", units: 3, credits: 26, tariffVersion: "1.0.0" },
    ];
    const used = async (name: string, selected: CatalogSnapshot, capturedModules: readonly PublishedModule[]) => {
      const publication = createPublication(selected, keys);
      publish(publication);
      const result = await observe(name, { artifacts: capturedModules.map(value => value.artifact) });
      assert.equal(result.status, "used");
      assert.equal(result.authorityId, source.authorityId);
      assert.equal(result.catalogDigest, sha256(publication.catalogBytes));
      assert.equal(result.plannerPolicy, "extension.artifact-planning/v3");
      assert.deepEqual(result.projection, { snapshot: sha256(publication.catalogBytes), window: selected.window.id,
        target: selected.window.target, complete: selected.window.complete,
        plugins: selected.window.plugins.map(query => query.extensionId), scope });
      assert.deepEqual(result.plannedEntries, [a1, b1, d1].map(lockEntry));
      assert.equal(result.artifactDelegations, capturedModules.length);
      assert.equal(result.plannerCalls, 1);
      assert.deepEqual(result.catalogReads, [source.authorityId]);
      assert.deepEqual(result.captures, capturedModules.map(value => ({ id: value.id, version: value.version, digest: value.artifact.digest })));
      assert.deepEqual(result.evaluated, ["extension.d@1.0.0", "extension.a@1.0.0", "extension.b@1.0.0"]);
      assert.equal(result.evaluations, 3);
      assert.equal(result.effects, 2);
      assert.deepEqual(result.dependencyCalls, [{ version: "1.0.0", units: 2 }, { version: "1.0.0", units: 3 }, { version: "1.0.0", units: 1 }]);
      assert.deepEqual(result.result, {
        first: { quote: expectedLedger[0], accepted: true }, second: { quote: expectedLedger[1], accepted: true },
        denied: { quote: { issuer: "extension.a", units: 1, credits: 10, tariffVersion: "1.0.0" }, accepted: false },
        ledger: expectedLedger, sharedDependency: true, authorityCalls: 4, receiverCalls: 3,
      });
      assert.ok(Array.isArray(result.publicRoots) && result.publicRoots.length === 4);
      for (const value of result.publicRoots) {
        assert.equal(typeof value, "string");
        const entry = await realpath(fileURLToPath(value as string));
        assert.ok(entry.startsWith(join(directory, "node_modules") + sep));
      }
      return result;
    };
    const accepted = await used("accepted", snapshot, modules);
    assert.deepEqual(accepted.exclusions, []);
    const permuted = await used("permuted-signed-window", { ...snapshot,
      window: { ...snapshot.window, plugins: [...coverage].reverse() }, releases: [...snapshot.releases].reverse(),
    }, [...modules].reverse());
    assert.notEqual(accepted.catalogDigest, permuted.catalogDigest);
    assert.notEqual(accepted.canonical, permuted.canonical);
    assert.deepEqual(permuted.plannedEntries, accepted.plannedEntries);
    assert.deepEqual(permuted.result, accepted.result);
    const unrelatedEmpty = await used("unrelated-empty-coverage", { ...snapshot,
      window: { ...snapshot.window, plugins: [...coverage, { extensionId: "extension.unrelated", namespacePath }] },
    }, modules);
    const moderated = await used("moderated-candidates", { ...snapshot, releases: snapshot.releases.map(row => ({
      ...row, status: row.extensionId === "extension.a" ? row.releaseVersion === "2.0.0" ? "yanked" : "deprecated"
        : row.extensionId === "extension.d" && row.releaseVersion === "2.0.0" ? "quarantined" : "active",
    })) }, [a1, b1, d1]);
    assert.deepEqual(moderated.exclusions, [
      { id: "extension.a", version: "2.0.0", reason: "release-yanked" },
      { id: "extension.d", version: "2.0.0", reason: "release-quarantined" },
    ]);
    const evidence = { profile: "signed-bounded-catalog-diamond", authorityId: source.authorityId,
      modules: modules.map(value => ({ ...lockEntry(value), publisherKeyDigest: value.artifact.trustedPublisher.keyDigest })),
      accepted, permuted, unrelatedEmpty, moderated, refusals,
      archiveDigests: Object.fromEntries(await Promise.all(Object.entries({ ...extraArchives, "@extension-foundation/node-artifact": archive })
        .map(async ([name, path]) => [name, sha256(await readFile(path))]))),
      consumerLock: sha256(await readFile(join(directory, "pnpm-lock.yaml"))) };
    if (env.EF_QUALIFICATION_ARTIFACT_DIR !== undefined) {
      assert.ok(isAbsolute(env.EF_QUALIFICATION_ARTIFACT_DIR));
      await writeFile(join(env.EF_QUALIFICATION_ARTIFACT_DIR, "catalog-artifact-journey.json"), JSON.stringify(evidence, null, 2), { flag: "wx" });
    }
    return evidence;
  } finally { await catalogRepository.close(); }
}
