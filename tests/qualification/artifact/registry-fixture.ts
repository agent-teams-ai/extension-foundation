import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { releases, selectedTools } from "./native-tools.ts";
import { createArtifactPublisher, type SignedFixture } from "./artifact-publication.ts";
export type { SignedFixture } from "./artifact-publication.ts";
import { createHttpsRegistryConfiguration } from "./registry-https.ts";

type Tools = Awaited<ReturnType<typeof selectedTools>>;
const object = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

async function freePort(): Promise<number> {
  const server = createServer();
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  const port = address.port;
  await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  return port;
}

export async function createRegistryFixture(directory: string, tools: Tools, transport: SignedFixture["transport"] = "loopback-http") {
  const storage = join(directory, "registry");
  const config = join(directory, "registry.yaml");
  const port = await freePort();
  const address = `127.0.0.1:${port}`;
  const repository = `${address}/publication`;
  await mkdir(storage);
  const https = transport === "https" ? await createHttpsRegistryConfiguration(directory, address) : undefined;
  const registryConfig = https?.registryConfig ?? join(directory, "registry-auth.json");
  if (https === undefined) await writeFile(registryConfig, JSON.stringify({ auths: {} }), { mode: 0o600 });
  await writeFile(config, `version: 0.1\nlog:\n  level: error\nstorage:\n  filesystem:\n    rootdirectory: ${JSON.stringify(storage)}\nhttp:\n  addr: ${address}\n`
    + (https?.httpConfiguration ?? "") + (https?.authConfiguration ?? ""));
  const registry = spawn(tools.registry.path, ["serve", config], { stdio: ["ignore", "pipe", "pipe"] });
  let ended = false;
  let spawnError: Error | undefined;
  let output = "";
  registry.stdout.on("data", (data: Buffer) => { output = (output + data.toString("utf8")).slice(-4_096); });
  registry.stderr.on("data", (data: Buffer) => { output = (output + data.toString("utf8")).slice(-4_096); });
  const closed = new Promise<void>(resolve => {
    registry.once("error", error => { spawnError = error; });
    registry.once("close", () => { ended = true; resolve(); });
  });
  const close = async (): Promise<void> => {
    if (ended) return;
    registry.kill("SIGTERM");
    const stopped = await Promise.race([closed.then(() => true), delay(3_000, undefined, { ref: false }).then(() => false)]);
    if (!stopped) { registry.kill("SIGKILL"); await closed; }
    assert.ok(ended, "Registry fixture must physically terminate before cleanup");
  };
  try {
    let ready = false;
    for (let attempt = 0; attempt < 100; attempt++) {
      assert.ok(!ended && !spawnError, `Registry did not start: ${spawnError?.message ?? output}`);
      ready = https === undefined
        ? await fetch(`http://${address}/v2/`, { signal: AbortSignal.timeout(1_000) }).then(response => response.status === 200, () => false)
        : await https.status().then(response => response.status === 200, () => false);
      if (ready) break;
      await delay(50);
    }
    assert.ok(ready, `Registry readiness deadline exceeded: ${output}`);
    const { publish, publishWasm } = await createArtifactPublisher(directory, tools, {
      repository, transport, registryConfig, ...(https === undefined ? {} : { caFile: https.caFile }),
    });
    const blobPath = (digest: string): string => {
      assert.match(digest, /^sha256:[a-f0-9]{64}$/);
      const hex = digest.slice(7);
      return join(storage, "docker", "registry", "v2", "blobs", "sha256", hex.slice(0, 2), hex, "data");
    };
    const moduleBlob = async (request: SignedFixture): Promise<string> => {
      const parsed: unknown = JSON.parse(await readFile(blobPath(request.digest), "utf8"));
      assert.ok(object(parsed) && Array.isArray(parsed.layers));
      const first: unknown = parsed.layers.at(0);
      assert.ok(object(first) && typeof first.digest === "string");
      return blobPath(first.digest);
    };
    assert.ok(registry.pid, "A live native registry process must have an identity");
    return { publish, publishWasm, blobPath, moduleBlob, close, tools: releases, processId: registry.pid, https };
  } catch (error) { await close(); throw error; }
}
