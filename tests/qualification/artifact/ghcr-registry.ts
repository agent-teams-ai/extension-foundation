import assert from "node:assert/strict";
import { lstat, mkdir, mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { createArtifactPublisher, type SignedFixture } from "./artifact-publication.ts";
import { selectedTools } from "./native-tools.ts";
import { qualifyRemoteRegistry, writeRegistryCredentials } from "./remote-registry.ts";

const owner = "agent-teams-ai";
const repositoryName = "agent-teams-ai/extension-foundation";
const repositoryId = 1333298097;
const object = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

export interface GhcrFixtureIdentity {
  readonly runId: string;
  readonly runAttempt: string;
  readonly nodeMajor: "24" | "26";
}

function identityPaths(identity: GhcrFixtureIdentity) {
  for (const value of [identity.runId, identity.runAttempt]) {
    assert.match(value, /^[1-9][0-9]{0,15}$/u);
    assert.ok(Number.isSafeInteger(Number(value)));
  }
  assert.ok(identity.nodeMajor === "24" || identity.nodeMajor === "26");
  const name = `extension-foundation-e2e-${identity.runId}-${identity.runAttempt}-${identity.nodeMajor}`;
  return { name, repository: `ghcr.io/${owner}/${name}`, path: `/orgs/${owner}/packages/container/${name}` };
}

function githubAccess() {
  assert.equal(process.env.GITHUB_ACTIONS, "true");
  assert.equal(process.env.GITHUB_REPOSITORY, repositoryName);
  assert.equal(process.env.GITHUB_REPOSITORY_ID, String(repositoryId));
  const token = process.env.GITHUB_TOKEN;
  const actor = process.env.GITHUB_ACTOR;
  assert.ok(token && actor, "The EF Actions fixture requires its job-scoped token and actor");
  const api = async (method: "GET" | "DELETE", path: string) => {
    const response = await fetch("https://api.github.com" + path, {
      method, redirect: "error", signal: AbortSignal.timeout(30_000),
      headers: { Accept: "application/vnd.github+json", Authorization: `Bearer ${token}`,
        "X-GitHub-Api-Version": "2026-03-10" },
    });
    const data: unknown = response.status === 200 ? await response.json() : undefined;
    if (response.status !== 200) await response.body?.cancel();
    return { status: response.status, data };
  };
  return { token, actor, api };
}

type Api = ReturnType<typeof githubAccess>["api"];

async function verifyRun(api: Api, identity: GhcrFixtureIdentity) {
  const response = await api("GET", `/repos/${repositoryName}/actions/runs/${identity.runId}`);
  assert.equal(response.status, 200, "The fixture must belong to an observable EF Actions run");
  const run = response.data;
  assert.ok(object(run) && object(run.repository) && object(run.head_repository));
  assert.equal(run.repository.id, repositoryId);
  assert.equal(run.head_repository.id, repositoryId);
  assert.equal(run.event, "push", "Only a trusted same-repository push may own a GHCR fixture");
  assert.equal(String(run.id), identity.runId);
  assert.ok(typeof run.run_attempt === "number" && run.run_attempt >= Number(identity.runAttempt));
}

function assertOwnedPackage(value: unknown, name: string) {
  assert.ok(object(value) && object(value.repository) && object(value.owner));
  assert.equal(value.name, name);
  assert.equal(value.package_type, "container");
  assert.equal(value.visibility, "private", "This fixture must never change package visibility");
  assert.equal(value.repository.id, repositoryId);
  assert.equal(value.owner.login, owner);
  assert.ok(typeof value.id === "number" && Number.isSafeInteger(value.id) && value.id > 0);
  return value.id;
}

async function waitForStatus(api: Api, path: string, expected: 200 | 404) {
  for (const pause of [0, 1_000, 2_000, 4_000, 8_000, 15_000, 30_000]) {
    if (pause > 0) await delay(pause);
    const response = await api("GET", path);
    if (response.status === expected) return response;
    assert.ok(response.status === 200 || response.status === 404,
      `GitHub package read returned unexpected HTTP ${response.status}`);
  }
  throw new Error(`GitHub package visibility did not reach HTTP ${expected} before its deadline`);
}

/** Exported for an owner-managed always/workflow_run fallback with the same narrow identity. */
export async function cleanupGhcrFixture(identity: GhcrFixtureIdentity, expectedDigest?: SignedFixture["digest"]) {
  const { api } = githubAccess();
  const target = identityPaths(identity);
  await verifyRun(api, identity);
  if (expectedDigest !== undefined) assert.match(expectedDigest, /^sha256:[a-f0-9]{64}$/u);
  const initial = await api("GET", target.path);
  if (initial.status === 404) return {
    package: target.name, deletedVersionIds: [], readbackStatus: 404,
    deletion: "already-absent-to-repository-token" as const,
  };
  assert.equal(initial.status, 200, "Cleanup requires readable package ownership");
  const packageId = assertOwnedPackage(initial.data, target.name);
  const listed = await api("GET", target.path + "/versions?per_page=100");
  assert.equal(listed.status, 200);
  assert.ok(Array.isArray(listed.data) && listed.data.length <= 1,
    "A unique fixture may own at most its one manifest version");
  const deletedVersionIds: number[] = [];
  const versions: readonly unknown[] = listed.data;
  for (const candidate of versions) {
    assert.ok(object(candidate) && typeof candidate.id === "number" && Number.isSafeInteger(candidate.id)
      && candidate.id > 0 && typeof candidate.name === "string"
      && object(candidate.metadata) && object(candidate.metadata.container)
      && Array.isArray(candidate.metadata.container.tags));
    assert.match(candidate.name, /^sha256:[a-f0-9]{64}$/u);
    assert.deepEqual(candidate.metadata.container.tags, ["qualification"]);
    if (expectedDigest !== undefined) assert.equal(candidate.name, expectedDigest);
    const versionPath = target.path + "/versions/" + String(candidate.id);
    const removed = await api("DELETE", versionPath);
    assert.equal(removed.status, 204, "The actual fixture version must be deleted by the supported API");
    await waitForStatus(api, versionPath, 404);
    deletedVersionIds.push(candidate.id);
  }
  const beforeDelete = await api("GET", target.path);
  if (beforeDelete.status === 200) {
    assert.equal(assertOwnedPackage(beforeDelete.data, target.name), packageId, "Cleanup must not follow a recreated package");
    const remaining = await api("GET", target.path + "/versions?per_page=100");
    assert.equal(remaining.status, 200);
    assert.ok(Array.isArray(remaining.data) && remaining.data.length === 0,
      "A newly published version must prevent whole-package deletion");
    // The namespace is owned by one run/attempt/runtime writer. GitHub does not
    // expose a conditional package DELETE; other writers are never admitted.
    const removed = await api("DELETE", target.path);
    assert.equal(removed.status, 204, "The unique empty fixture package must be deleted");
  } else assert.equal(beforeDelete.status, 404);
  await waitForStatus(api, target.path, 404);
  return { package: target.name, packageId, deletedVersionIds, readbackStatus: 404, deletion: "soft-deleted" as const };
}

/** Private disposable EF package: push/sign, installed verification/use, delete/readback. */
export async function qualifyGhcrRegistry(
  repository: string, temporary: string, directory: string,
  tools: Awaited<ReturnType<typeof selectedTools>>, source: string,
) {
  assert.equal(process.env.GITHUB_EVENT_NAME, "push", "GHCR publication is a trusted-push qualification only");
  const { token, actor, api } = githubAccess();
  const runId = process.env.GITHUB_RUN_ID;
  const runAttempt = process.env.GITHUB_RUN_ATTEMPT;
  const nodeMajor = process.versions.node.split(".").at(0);
  assert.ok(runId && runAttempt && (nodeMajor === "24" || nodeMajor === "26"));
  const identity: GhcrFixtureIdentity = { runId, runAttempt, nodeMajor };
  const target = identityPaths(identity);
  await verifyRun(api, identity);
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
      "org.opencontainers.image.source": "https://github.com/" + repositoryName,
      "org.opencontainers.image.description": "Disposable private EF registry qualification",
    });
    const published = await waitForStatus(api, target.path, 200);
    packageId = assertOwnedPackage(published.data, target.name);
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
    if (publicationAttempted) cleanup = await cleanupGhcrFixture(identity, good?.digest);
  } catch (error) { errors.push(error); }
  try {
    await rm(owned, { recursive: true, force: true });
    await assert.rejects(lstat(owned), (error: unknown) =>
      error instanceof Error && "code" in error && error.code === "ENOENT");
  } catch (error) { errors.push(error); }
  if (errors.length > 0) throw new AggregateError(errors, "GHCR qualification or its required cleanup failed");
  assert.ok(good && observation && cleanup && packageId);
  assert.equal(cleanup.deletion, "soft-deleted", "A passing roundtrip must observe its own real deletion");
  assert.equal(cleanup.deletedVersionIds.length, 1);
  return { registry: "ghcr.io", repository: target.repository, digest: good.digest, visibility: "private",
    packageId, identity, observation, cleanup, ownedCredentialsAndKeysRemoved: true };
}
