import assert from "node:assert/strict";
import { lstat, mkdir, mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { createArtifactPublisher, type SignedFixture } from "./artifact-publication.ts";
import {
  assertOwnedGhcrPackage, cleanupGhcrFixture, ghcrAccess, ghcrFixturePaths, ghcrRepositoryName,
  verifyGhcrRun, waitForGhcrStatus, type GhcrFixtureIdentity,
} from "./ghcr-package.ts";
import { selectedTools } from "./native-tools.ts";
import { qualifyRemoteRegistry, writeRegistryCredentials } from "./remote-registry.ts";

const object = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

/** Private disposable EF package: push/sign, installed verification/use, delete/readback. */
export async function qualifyGhcrRegistry(
  repository: string, temporary: string, directory: string,
  tools: Awaited<ReturnType<typeof selectedTools>>, source: string,
) {
  assert.equal(process.env.GITHUB_EVENT_NAME, "push", "GHCR publication is a trusted-push qualification only");
  const { token, actor, api } = ghcrAccess();
  const runId = process.env.GITHUB_RUN_ID;
  const runAttempt = process.env.GITHUB_RUN_ATTEMPT;
  const nodeMajor = process.versions.node.split(".").at(0);
  assert.ok(runId && runAttempt && (nodeMajor === "24" || nodeMajor === "26"));
  const identity: GhcrFixtureIdentity = { runId, runAttempt, nodeMajor };
  const target = ghcrFixturePaths(identity);
  await verifyGhcrRun(api, identity);
  const prior = await api("GET", target.path);
  assert.equal(prior.status, 404, "Never publish into or delete an already existing package");
  const owned = await mkdtemp(join(temporary, "ghcr-registry-"));
  const publisherDirectory = join(owned, "publisher");
  const stagingRoot = join(owned, "staging");
  let publicationAttempted = false;
  let good: SignedFixture | undefined;
  let observation: Awaited<ReturnType<typeof qualifyRemoteRegistry>> | undefined;
  let cleanup: Awaited<ReturnType<typeof cleanupGhcrFixture>> | undefined;
  let packageId: number | undefined;
  const errors: unknown[] = [];
  try {
    await mkdir(publisherDirectory);
    await mkdir(stagingRoot);
    const credentials = await writeRegistryCredentials(owned, "ghcr.io", actor, token);
    const publisher = await createArtifactPublisher(publisherDirectory, tools, {
      repository: target.repository, transport: "https", registryConfig: credentials.registryConfig,
    });
    publicationAttempted = true;
    good = await publisher.publish("qualification", source, {
      "org.opencontainers.image.source": "https://github.com/" + ghcrRepositoryName,
      "org.opencontainers.image.description": "Disposable private EF registry qualification",
    });
    const published = await waitForGhcrStatus(api, target.path, 200);
    packageId = assertOwnedGhcrPackage(published.data, target.name);
    const versions = await api("GET", target.path + "/versions?per_page=100");
    assert.equal(versions.status, 200);
    assert.ok(Array.isArray(versions.data) && versions.data.length === 1);
    const version: unknown = versions.data.at(0);
    assert.ok(object(version) && typeof version.id === "number" && Number.isSafeInteger(version.id) && version.id > 0);
    assert.equal(version.name, good.digest, "GHCR's version must identify the exact ORAS-resolved manifest");
    observation = await qualifyRemoteRegistry(repository, directory, tools, {
      profile: "ghcr", stagingRoot, good, ...credentials,
    });
  } catch (error) { errors.push(error); }
  try {
    if (publicationAttempted) cleanup = await cleanupGhcrFixture(identity, good?.digest, packageId);
  } catch (error) { errors.push(error); }
  try {
    await rm(owned, { recursive: true, force: true });
    await assert.rejects(lstat(owned), (error: unknown) =>
      error instanceof Error && "code" in error && error.code === "ENOENT");
  } catch (error) { errors.push(error); }
  if (errors.length > 0) throw new AggregateError(errors, "GHCR qualification or its required cleanup failed");
  assert.ok(good && observation && cleanup && packageId);
  assert.ok(cleanup.deletion === "whole-package-soft-deleted", "A passing roundtrip must observe its own real deletion");
  assert.equal(cleanup.packageId, packageId);
  assert.equal(cleanup.containedVersionIds.length, 1);
  return { registry: "ghcr.io", repository: target.repository, digest: good.digest, visibility: "private",
    packageId, identity, observation, cleanup, ownedCredentialsAndKeysRemoved: true };
}
