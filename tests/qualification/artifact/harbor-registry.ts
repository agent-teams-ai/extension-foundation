import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { createArtifactPublisher, type SignedFixture } from "./artifact-publication.ts";
import { createHarborFixture } from "./harbor-install.ts";
import { runFile, selectedTools } from "./native-tools.ts";
import { qualifyRemoteRegistry, writeRegistryCredentials } from "./remote-registry.ts";

const object = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

/** Real private Harbor project, separate write/read robots and installed consumer. */
export async function qualifyHarborRegistry(
  repository: string, temporary: string, directory: string,
  tools: Awaited<ReturnType<typeof selectedTools>>, source: string,
) {
  const fixture = await createHarborFixture(temporary, tools);
  const { api } = fixture;
  const project = "ef-qualification-" + randomBytes(6).toString("hex");
  const projectPath = "/projects/" + project;
  const repositoryPath = projectPath + "/repositories/publication";
  const robots: number[] = [];
  const errors: unknown[] = [];
  let projectCreated = false;
  let good: SignedFixture | undefined;
  let observation: Awaited<ReturnType<typeof qualifyRemoteRegistry>> | undefined;
  let physicalCleanup: Awaited<ReturnType<typeof fixture.close>> | undefined;
  const readbackAbsent = async (path: string) => {
    const response = await api("GET", path);
    assert.equal(response.status, 404, "The removed fixture resource must not remain readable");
  };
  try {
    assert.equal((await api("GET", projectPath)).status, 404);
    assert.equal((await api("POST", "/projects", {
      project_name: project, metadata: { public: "false" }, storage_limit: 16 * 1024 * 1024,
    })).status, 201);
    projectCreated = true;
    const details = await api("GET", projectPath);
    assert.equal(details.status, 200);
    assert.ok(object(details.data) && object(details.data.metadata));
    assert.equal(details.data.name, project);
    assert.equal(details.data.metadata.public, "false");
    const createRobot = async (name: "publisher" | "reader", actions: readonly ("pull" | "push")[]) => {
      const created = await api("POST", "/robots", {
        name, level: "project", duration: 1, description: "Disposable EF qualification",
        permissions: [{ kind: "project", namespace: project,
          access: actions.map(action => ({ resource: "repository", action, effect: "allow" })) }],
      });
      assert.equal(created.status, 201);
      const robot = created.data;
      assert.ok(object(robot) && typeof robot.id === "number" && Number.isSafeInteger(robot.id) && robot.id > 0
        && typeof robot.name === "string" && typeof robot.secret === "string" && robot.secret.length > 0
        && typeof robot.expires_at === "number" && robot.expires_at > Date.now() / 1_000);
      robots.push(robot.id);
      const credentialDirectory = join(fixture.owned, name + "-credentials");
      await mkdir(credentialDirectory);
      return writeRegistryCredentials(credentialDirectory, fixture.address, robot.name, robot.secret);
    };
    const publisherCredentials = await createRobot("publisher", ["pull", "push"]);
    const readerCredentials = await createRobot("reader", ["pull"]);
    const publisherDirectory = join(fixture.owned, "publisher");
    const stagingRoot = join(fixture.owned, "staging");
    await mkdir(publisherDirectory);
    await mkdir(stagingRoot);
    const environment = fixture.tls.environment();
    const publisher = await createArtifactPublisher(publisherDirectory, tools, {
      repository: fixture.address + "/" + project + "/publication", transport: "https",
      registryConfig: publisherCredentials.registryConfig, caFile: fixture.tls.caFile, environment,
    });
    const published = await publisher.publish("qualification", source);
    good = { ...published, registryConfig: readerCredentials.registryConfig };
    let artifact: unknown;
    for (const pause of [0, 250, 500, 1_000, 2_000, 4_000]) {
      if (pause > 0) await delay(pause);
      const response = await api("GET", repositoryPath + "/artifacts/" + good.digest);
      if (response.status === 200) { artifact = response.data; break; }
      assert.equal(response.status, 404);
    }
    assert.ok(object(artifact));
    assert.equal(artifact.digest, good.digest, "Harbor's artifact must identify the exact ORAS-resolved manifest");
    observation = await qualifyRemoteRegistry(repository, directory, tools, {
      profile: "harbor", stagingRoot, good, ...readerCredentials, environment,
      wrongCaEnvironment: fixture.tls.environment(fixture.tls.wrongCaFile),
    });
    // This same robot successfully pulled the signed artifact above; a write must be refused.
    await assert.rejects(runFile(tools.oras.path, ["tag", "--ca-file", fixture.tls.caFile,
      "--registry-config", readerCredentials.registryConfig, good.repository + "@" + good.digest, "reader-write-must-refuse"],
    { env: environment, timeout: 30_000, maxBuffer: 1024 * 1024 }), (error: unknown) =>
      error instanceof Error && "stderr" in error && typeof error.stderr === "string"
      && /(?:denied|unauthorized|forbidden|401|403)/iu.test(error.stderr));
    await readbackAbsent(repositoryPath + "/artifacts/reader-write-must-refuse");
  } catch (error) { errors.push(error); }
  const semanticCleanupStart = errors.length;
  if (good !== undefined) {
    try {
      const path = repositoryPath + "/artifacts/" + good.digest;
      assert.equal((await api("DELETE", path)).status, 200);
      await readbackAbsent(path);
    } catch (error) { errors.push(error); }
  }
  for (const id of robots) {
    try {
      const path = "/robots/" + String(id);
      assert.equal((await api("DELETE", path)).status, 200);
      await readbackAbsent(path);
    } catch (error) { errors.push(error); }
  }
  if (projectCreated) {
    try {
      const removed = await api("DELETE", repositoryPath);
      assert.ok(removed.status === 200 || removed.status === 404);
      await readbackAbsent(repositoryPath);
      assert.equal((await api("DELETE", projectPath)).status, 200);
      await readbackAbsent(projectPath);
    } catch (error) { errors.push(error); }
  }
  const semanticCleanupSucceeded = errors.length === semanticCleanupStart;
  try { physicalCleanup = await fixture.close(); } catch (error) { errors.push(error); }
  if (errors.length > 0) throw new AggregateError(errors, "Harbor qualification or its required cleanup failed");
  assert.ok(good && observation && physicalCleanup && semanticCleanupSucceeded && robots.length === 2);
  return {
    registry: "Harbor", project, repository: good.repository, digest: good.digest, visibility: "private",
    evidence: fixture.evidence, observation, readerPushRefused: true,
    artifactAndRobotsAndProjectAbsent: true, physicalCleanup,
  };
}
