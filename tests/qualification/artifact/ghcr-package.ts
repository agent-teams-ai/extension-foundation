import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";

const owner = "agent-teams-ai";
export const ghcrRepositoryName = "agent-teams-ai/extension-foundation";
const repositoryId = 1333298097;
const object = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

export interface GhcrFixtureIdentity {
  readonly runId: string;
  readonly runAttempt: string;
  readonly nodeMajor: "24" | "26";
}

export function ghcrFixturePaths(identity: GhcrFixtureIdentity) {
  for (const value of [identity.runId, identity.runAttempt]) {
    assert.match(value, /^[1-9][0-9]{0,15}$/u);
    assert.ok(Number.isSafeInteger(Number(value)));
  }
  assert.ok(identity.nodeMajor === "24" || identity.nodeMajor === "26");
  const name = `extension-foundation-e2e-${identity.runId}-${identity.runAttempt}-${identity.nodeMajor}`;
  return { name, repository: `ghcr.io/${owner}/${name}`, path: `/orgs/${owner}/packages/container/${name}` };
}

export function ghcrAccess() {
  assert.equal(process.env.GITHUB_ACTIONS, "true");
  assert.equal(process.env.GITHUB_REPOSITORY, ghcrRepositoryName);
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
    const reader = response.body?.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    try {
      if (reader !== undefined) {
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          size += value.byteLength;
          assert.ok(size <= 1024 * 1024, "GitHub fixture API response exceeded its bounded capture");
          chunks.push(value);
        }
      }
    } finally {
      if (reader !== undefined) {
        try { await reader.cancel(); } finally { reader.releaseLock(); }
      }
    }
    let data: unknown;
    if (size > 0) {
      try { data = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(chunks))); }
      catch { if (response.status === 200) throw new Error("GitHub fixture API returned malformed JSON"); }
    }
    const message = object(data) && typeof data.message === "string"
      ? data.message.replaceAll(token, "[redacted]").slice(0, 512) : undefined;
    return { status: response.status, data, message };
  };
  return { token, actor, api };
}

type Api = ReturnType<typeof ghcrAccess>["api"];

export async function verifyGhcrRun(api: Api, identity: GhcrFixtureIdentity) {
  const response = await api("GET", `/repos/${ghcrRepositoryName}/actions/runs/${identity.runId}`);
  assert.equal(response.status, 200, "The fixture must belong to an observable EF Actions run");
  const run = response.data;
  assert.ok(object(run) && object(run.repository) && object(run.head_repository));
  assert.equal(run.repository.id, repositoryId);
  assert.equal(run.head_repository.id, repositoryId);
  assert.equal(run.event, "push", "Only a trusted same-repository push may own a GHCR fixture");
  assert.equal(String(run.id), identity.runId);
  assert.ok(typeof run.run_attempt === "number" && run.run_attempt >= Number(identity.runAttempt));
}

export function assertOwnedGhcrPackage(value: unknown, name: string) {
  assert.ok(object(value) && object(value.repository) && object(value.owner));
  assert.equal(value.name, name);
  assert.equal(value.package_type, "container");
  assert.equal(value.visibility, "private", "This fixture must never change package visibility");
  assert.equal(value.repository.id, repositoryId);
  assert.equal(value.owner.login, owner);
  assert.ok(typeof value.id === "number" && Number.isSafeInteger(value.id) && value.id > 0);
  return value.id;
}

export async function waitForGhcrStatus(api: Api, path: string, expected: 200 | 404) {
  for (const pause of [0, 1_000, 2_000, 4_000, 8_000, 15_000, 30_000]) {
    if (pause > 0) await delay(pause);
    const response = await api("GET", path);
    if (response.status === expected) return response;
    assert.ok(response.status === 200 || response.status === 404,
      `GitHub package read returned unexpected HTTP ${response.status}`);
  }
  throw new Error(`GitHub package visibility did not reach HTTP ${expected} before its deadline`);
}

async function ownedVersions(api: Api, path: string, expectedDigest?: `sha256:${string}`) {
  const listed = await api("GET", path + "/versions?per_page=100");
  assert.equal(listed.status, 200);
  assert.ok(Array.isArray(listed.data) && listed.data.length <= 1,
    "A unique fixture may own at most its one manifest version");
  const versions: readonly unknown[] = listed.data;
  return versions.map(candidate => {
    assert.ok(object(candidate) && typeof candidate.id === "number" && Number.isSafeInteger(candidate.id)
      && candidate.id > 0 && typeof candidate.name === "string"
      && object(candidate.metadata) && object(candidate.metadata.container)
      && Array.isArray(candidate.metadata.container.tags));
    assert.match(candidate.name, /^sha256:[a-f0-9]{64}$/u);
    assert.deepEqual(candidate.metadata.container.tags, ["qualification"]);
    if (expectedDigest !== undefined) assert.equal(candidate.name, expectedDigest);
    return { id: candidate.id, digest: candidate.name };
  });
}

/** Node-only owner also used by the always cleanup job without installing native tooling. */
export async function cleanupGhcrFixture(
  identity: GhcrFixtureIdentity, expectedDigest?: `sha256:${string}`, expectedPackageId?: number,
) {
  const { api } = ghcrAccess();
  const target = ghcrFixturePaths(identity);
  await verifyGhcrRun(api, identity);
  if (expectedDigest !== undefined) assert.match(expectedDigest, /^sha256:[a-f0-9]{64}$/u);
  const initial = await api("GET", target.path);
  if (initial.status === 404) return {
    package: target.name, containedVersionIds: [], readbackStatus: 404,
    deletion: "already-absent-to-repository-token" as const,
  };
  assert.equal(initial.status, 200, "Cleanup requires readable package ownership");
  const packageId = assertOwnedGhcrPackage(initial.data, target.name);
  if (expectedPackageId !== undefined) assert.equal(packageId, expectedPackageId,
    "Cleanup must retain the package identity observed by publication");
  const versions = await ownedVersions(api, target.path, expectedDigest);
  if (expectedDigest !== undefined) assert.equal(versions.length, 1,
    "A completed publication must still have its one exact fixture version");

  const beforeDelete = await api("GET", target.path);
  assert.equal(beforeDelete.status, 200, "Only our observed package DELETE may establish cleanup");
  assert.equal(assertOwnedGhcrPackage(beforeDelete.data, target.name), packageId,
    "Cleanup must not follow a recreated package");
  assert.deepEqual(await ownedVersions(api, target.path, expectedDigest), versions,
    "A new or changed version must prevent whole-package deletion");
  // GitHub supports deleting an entire private package. This fixture owns only
  // the checked unique run/attempt/runtime package; it never deletes by prefix.
  // GitHub exposes no conditional DELETE, so one writer remains an explicit
  // fixture requirement. This reports whole-package soft deletion, not a
  // successful version DELETE or irreversible storage reclamation.
  const removed = await api("DELETE", target.path);
  assert.equal(removed.status, 204, "The owned whole-package DELETE must succeed"
    + (removed.message === undefined ? "" : ": " + removed.message));
  await waitForGhcrStatus(api, target.path, 404);
  for (const version of versions) await waitForGhcrStatus(api, target.path + "/versions/" + String(version.id), 404);
  return { package: target.name, packageId, containedVersionIds: versions.map(version => version.id),
    readbackStatus: 404, containedVersionsReadbackStatus: 404,
    deletion: "whole-package-soft-deleted" as const };
}
