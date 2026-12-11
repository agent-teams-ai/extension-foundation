import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { lstat, mkdir, mkdtemp, open, readFile, readdir, rm, statfs, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { cpus, networkInterfaces, totalmem } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { artifactEnvironment } from "./artifact-publication.ts";
import { harborApi } from "./harbor-http.ts";
import { runFile, selectedTools } from "./native-tools.ts";
import { createRegistryTls } from "./registry-tls.ts";

export const harborRelease = Object.freeze({
  version: "2.15.5",
  archive: { name: "harbor-offline-installer-v2.15.5.tgz", bytes: 783_838_458,
    digest: "18f9d4c47ad603743591e814b6c32136532ba7670132a94f4d9661f0fe46882c" },
  signature: { name: "harbor-offline-installer-v2.15.5.tgz.sigstore.json", bytes: 10_152,
    digest: "75b6430ad983e5444a47e3dd7fa386bd6cdce653d0a6dac63efae83115f25c67" },
  identity: "https://github.com/goharbor/harbor/.github/workflows/publish_release.yml@refs/tags/v2.15.5",
});

const object = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);
const absent = (error: unknown): boolean => error instanceof Error && "code" in error && error.code === "ENOENT";

async function download(directory: string, asset: { readonly name: string; readonly bytes: number; readonly digest: string }) {
  const path = join(directory, asset.name);
  const response = await fetch("https://github.com/goharbor/harbor/releases/download/v2.15.5/" + asset.name,
    { signal: AbortSignal.timeout(300_000) });
  assert.equal(response.status, 200);
  assert.ok(response.body);
  const reader = response.body.getReader();
  const file = await open(path, "wx", 0o600);
  const hash = createHash("sha256");
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      assert.ok(size <= asset.bytes, "The pinned Harbor download exceeded its exact length");
      hash.update(value);
      let offset = 0;
      while (offset < value.byteLength) {
        const written = await file.write(value, offset, value.byteLength - offset);
        assert.ok(written.bytesWritten > 0);
        offset += written.bytesWritten;
      }
    }
  } finally {
    try { await file.close(); }
    finally { try { await reader.cancel(); } finally { reader.releaseLock(); } }
  }
  assert.equal(size, asset.bytes);
  assert.equal(hash.digest("hex"), asset.digest, "Only the exact upstream release may execute");
  return path;
}

async function selectedPorts(hostname: string) {
  const servers = [createServer(), createServer()];
  try {
    await Promise.all(servers.map(server => new Promise<void>((resolve, reject) => {
      server.once("error", reject);
      server.listen(0, hostname, resolve);
    })));
    const ports = servers.map(server => {
      const address = server.address();
      assert.ok(address !== null && typeof address !== "string");
      return address.port;
    });
    const [http, https] = ports;
    assert.ok(http && https && http !== https);
    return { http, https };
  } finally {
    await Promise.all(servers.filter(server => server.listening).map(server =>
      new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()))));
  }
}

interface HarborImage { readonly reference: string; readonly digest: string }

/** Exact official offline installer on one otherwise empty, disposable Docker daemon. */
export async function createHarborFixture(temporary: string, tools: Awaited<ReturnType<typeof selectedTools>>) {
  assert.equal(process.env.GITHUB_ACTIONS, "true");
  assert.equal(process.env.RUNNER_ENVIRONMENT, "github-hosted");
  assert.equal(process.platform, "linux");
  assert.equal(process.arch, "x64");
  for (const legacy of ["/data/secretkey", "/data/defaultalias"]) {
    await assert.rejects(lstat(legacy), absent, "Upstream prepare must not move an unrelated legacy installation");
  }
  const environment = artifactEnvironment();
  const command = (file: string, args: readonly string[], timeout = 60_000) =>
    runFile(file, [...args], { timeout, maxBuffer: 4 * 1024 * 1024, env: environment });
  assert.equal((await command("docker", ["ps", "--all", "--quiet"])).stdout.trim(), "",
    "The official installer requires its own fresh Docker daemon");
  const imageInventory = async () => {
    const output = await command("docker", ["image", "ls", "--all", "--no-trunc", "--format", "{{.ID}} {{.Repository}}:{{.Tag}}"]);
    const ids = new Set<string>();
    const references = new Map<string, string>();
    for (const line of output.stdout.trim().split(/\r?\n/u).filter(Boolean)) {
      const [id, reference] = line.split(" ");
      assert.ok(id && reference);
      assert.match(id, /^sha256:[a-f0-9]{64}$/u);
      ids.add(id);
      if (reference !== "<none>:<none>") references.set(reference, id);
    }
    return { ids, references };
  };
  const originalImages = await imageInventory();
  const dockerVersion = (await command("docker", ["version", "--format", "{{.Server.Version}}"])).stdout.trim();
  const composeVersion = (await command("docker", ["compose", "version", "--short"])).stdout.trim();
  const hostname = Object.entries(networkInterfaces()).filter(([name]) => !/^(?:lo$|docker|br-|veth|virbr)/u.test(name))
    .flatMap(([, addresses]) => addresses ?? []).find(address => !address.internal && address.family === "IPv4"
      && /^(?:10\.|192\.168\.|172\.(?:1[6-9]|2[0-9]|3[01])\.)/u.test(address.address))?.address;
  assert.ok(hostname, "Harbor requires an assigned private IPv4 address, not a loopback hostname");
  const owned = await mkdtemp(join(temporary, "harbor-registry-"));
  assert.match(owned, /^\/[a-zA-Z0-9._/-]+$/u, "The upstream shell installer requires simple absolute fixture paths");
  const bundle = join(owned, "harbor");
  const composeName = "ef-harbor-" + randomBytes(8).toString("hex");
  environment.COMPOSE_PROJECT_NAME = composeName;
  environment.HARBOR_BUNDLE_DIR = bundle;
  environment.TERM = "xterm";
  delete environment.host;
  const compose = ["compose", "--project-name", composeName, "--file", join(bundle, "docker-compose.yml")];
  // The official prepare container writes root-owned secret configuration.
  // Run its installer and Compose as root, with only these non-secret values.
  // No sudo -E, inherited token, chmod relaxation or alternate Docker context.
  const rootArguments = ["-n", "--", "/usr/bin/env", "--ignore-environment",
    "PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin",
    "HOME=/root", "LANG=C.UTF-8", "TERM=xterm",
    "COMPOSE_PROJECT_NAME=" + composeName, "HARBOR_BUNDLE_DIR=" + bundle];
  const images: HarborImage[] = [];
  let installationAttempted = false;
  let api: ReturnType<typeof harborApi> | undefined;
  let wasReady = false;
  let closed = false;
  const close = async () => {
    if (closed) return { containersStopped: true, networksRemoved: true, volumesRemoved: true, ownedFilesRemoved: true, ownedImagesRemoved: true, preexistingImagesPreserved: true };
    const errors: unknown[] = [];
    let stopped = false;
    if (installationAttempted) {
      try {
        // Official prepare is --rm, but an interrupted installer can leave its container.
        const prepare = images.find(image => image.reference === "goharbor/prepare:v2.15.5");
        if (prepare !== undefined) {
          const ids = (await command("docker", ["ps", "--all", "--quiet", "--filter", "ancestor=" + prepare.digest]))
            .stdout.trim().split(/\s+/u).filter(Boolean);
          if (ids.length > 0) await command("docker", ["rm", "--force", ...ids]);
        }
        const present = await lstat(join(bundle, "docker-compose.yml")).then(() => true, error => {
          if (absent(error)) return false;
          throw error;
        });
        if (present) await command("sudo", [...rootArguments, "docker", ...compose, "down", "--volumes", "--remove-orphans", "--timeout", "30"], 120_000);
      } catch (error) { errors.push(error); }
    }
    try {
      for (const args of [
        ["ps", "--all", "--quiet"], ["network", "ls", "--quiet"], ["volume", "ls", "--quiet"],
      ]) assert.equal((await command("docker", [...args, "--filter", "label=com.docker.compose.project=" + composeName])).stdout.trim(), "");
      if (installationAttempted) assert.equal((await command("docker", ["ps", "--all", "--quiet"])).stdout.trim(), "",
        "The isolated fixture must not leave any installer or service container alive");
      if (wasReady && api !== undefined) await assert.rejects(api("GET", "/health"));
      stopped = true;
    } catch (error) { errors.push(error); }
    if (stopped) {
      if (installationAttempted) {
        try {
          const present = await imageInventory();
          const references = images.filter(image => !originalImages.ids.has(image.digest) && present.references.has(image.reference));
          for (const image of references) assert.equal(present.references.get(image.reference), image.digest,
            "Cleanup must never remove a reference whose image identity changed");
          // --no-prune preserves unrelated dangling parents. Pre-existing IDs,
          // including untagged cache entries, are never candidates for removal.
          if (references.length > 0) await command("docker", ["image", "rm", "--no-prune",
            ...references.map(image => image.reference)], 120_000);
          const after = await imageInventory();
          assert.ok(images.every(image => originalImages.ids.has(image.digest) || !after.ids.has(image.digest)));
          assert.ok([...originalImages.ids].every(id => after.ids.has(id)), "Every pre-existing image ID must survive");
          for (const [reference, id] of originalImages.references) assert.equal(after.references.get(reference), id);
        } catch (error) { errors.push(error); }
      }
      try {
        assert.ok((await lstat(owned)).isDirectory());
        await rm(owned, { recursive: true, force: true }).catch(async (error: unknown) => {
          if (!(error instanceof Error) || !("code" in error) || !["EACCES", "EPERM"].includes(String(error.code))) throw error;
          await command("sudo", [...rootArguments, "rm", "-rf", "--", owned], 60_000);
        });
        await assert.rejects(lstat(owned), absent);
      } catch (error) { errors.push(error); }
    }
    if (errors.length > 0) throw new AggregateError(errors, "Harbor fixture cleanup failed");
    assert.ok(stopped);
    closed = true;
    return { containersStopped: true, networksRemoved: true, volumesRemoved: true, ownedFilesRemoved: true, ownedImagesRemoved: true, preexistingImagesPreserved: true };
  };
  try {
    const daemon = (await command("docker", ["info", "--format", "{{.ID}}"])).stdout.trim();
    assert.ok(daemon.length > 0);
    assert.equal((await command("sudo", [...rootArguments, "docker", "info", "--format", "{{.ID}}"])).stdout.trim(), daemon,
      "The installer and cleanup must use the same isolated Docker daemon");
    assert.equal((await command("sudo", [...rootArguments, "docker", "compose", "version", "--short"])).stdout.trim(), composeVersion);
    const filesystem = await statfs(owned, { bigint: true });
    const capacity = { cpus: cpus().length, totalMemoryBytes: totalmem(),
      filesystemTotalBytes: (filesystem.blocks * filesystem.bsize).toString(),
      filesystemAvailableBytes: (filesystem.bavail * filesystem.bsize).toString() };
    const archive = await download(owned, harborRelease.archive);
    const signature = await download(owned, harborRelease.signature);
    await command(tools.cosign.path, ["verify-blob", "--bundle", signature,
      "--certificate-oidc-issuer", "https://token.actions.githubusercontent.com",
      "--certificate-identity", harborRelease.identity, archive], 120_000);
    const members = (await command("tar", ["--list", "--gzip", "--file", archive])).stdout.trim().split(/\r?\n/u);
    assert.ok(members.length > 0 && members.every(member => member.startsWith("harbor/")
      && !member.split("/").includes("..") && !member.includes("\\")));
    await command("tar", ["--extract", "--gzip", "--file", archive, "--directory", owned, "--no-same-owner"], 120_000);
    await rm(archive);
    const archives = (await readdir(bundle)).filter(name => /^harbor.*\.tar\.gz$/u.test(name));
    assert.equal(archives.length, 1);
    const imageName = archives.at(0);
    assert.ok(imageName);
    const imageArchive = join(bundle, imageName);
    const manifest: unknown = JSON.parse((await command("tar", ["--extract", "--gzip", "--to-stdout", "--file", imageArchive, "manifest.json"], 120_000)).stdout);
    assert.ok(Array.isArray(manifest) && manifest.length > 0);
    const entries: readonly unknown[] = manifest;
    for (const entry of entries) {
      assert.ok(object(entry) && typeof entry.Config === "string" && Array.isArray(entry.RepoTags));
      const digest = /^(?:blobs\/sha256\/)?([a-f0-9]{64})(?:\.json)?$/u.exec(entry.Config)?.at(1);
      assert.ok(digest, "The signed offline archive must bind each image to its config digest");
      const tags: readonly unknown[] = entry.RepoTags;
      for (const reference of tags) {
        assert.ok(typeof reference === "string" && /^goharbor\/[a-z0-9-]+:[a-zA-Z0-9._-]+$/u.test(reference));
        assert.ok(!images.some(image => image.reference === reference));
        images.push({ reference, digest: "sha256:" + digest });
      }
    }
    assert.ok(images.some(image => image.reference === "goharbor/prepare:v2.15.5"));
    for (const image of images) {
      const existing = originalImages.references.get(image.reference);
      assert.ok(existing === undefined || existing === image.digest, "The fixture cannot replace pre-existing Harbor image bytes");
    }
    const tlsDirectory = join(owned, "tls");
    await mkdir(tlsDirectory);
    const tls = await createRegistryTls(tlsDirectory, hostname);
    const ports = await selectedPorts(hostname);
    const address = hostname + ":" + String(ports.https);
    const password = randomBytes(32).toString("hex");
    const data = join(owned, "data");
    const logs = join(owned, "logs");
    const template = await readFile(join(bundle, "harbor.yml.tmpl"), "utf8");
    const replacements = [
      ["hostname: reg.mydomain.com", "hostname: " + hostname],
      ["  port: 80", "  port: " + String(ports.http)],
      ["  port: 443", "  port: " + String(ports.https)],
      ["  certificate: /your/certificate/path", "  certificate: " + tls.certificateFile],
      ["  private_key: /your/private/key/path", "  private_key: " + tls.keyFile],
      ["harbor_admin_password: Harbor12345", "harbor_admin_password: " + password],
      ["  password: root123", "  password: " + randomBytes(32).toString("hex")],
      ["data_volume: /data", "data_volume: " + data],
      ["    location: /var/log/harbor", "    location: " + logs],
    ] as const;
    let configuration = template;
    for (const [before, after] of replacements) {
      assert.equal(configuration.split(before).length, 2, "The pinned upstream configuration must match exactly");
      configuration = configuration.replace(before, after);
    }
    await writeFile(join(bundle, "harbor.yml"), configuration, { mode: 0o600, flag: "wx" });
    api = harborApi(address, await readFile(tls.caFile), password);
    installationAttempted = true;
    // Coreutils timeout owns the installer's process group. No security options are rewritten.
    await runFile("sudo", [...rootArguments, "timeout", "--signal=TERM", "--kill-after=10s", "600s", "bash", "./install.sh"],
      { cwd: bundle, env: environment, timeout: 620_000, maxBuffer: 4 * 1024 * 1024 });
    await rm(imageArchive);
    for (const image of images) {
      assert.equal((await command("docker", ["image", "inspect", "--format", "{{.Id}}", image.reference])).stdout.trim(), image.digest);
    }
    const loadedImages = await imageInventory();
    assert.ok([...loadedImages.ids].every(id => originalImages.ids.has(id) || images.some(image => image.digest === id)),
      "The installer may only add images bound by the signed offline archive");
    const runningImages = (await command("sudo", [...rootArguments, "docker", ...compose, "config", "--images"])).stdout.trim().split(/\r?\n/u);
    assert.ok(runningImages.length > 0 && runningImages.every(reference => images.some(image => image.reference === reference)));
    let health: unknown;
    for (let attempt = 0; attempt < 60; attempt++) {
      const response = await api("GET", "/health").catch(() => undefined);
      if (response?.status === 200 && object(response.data) && response.data.status === "healthy") {
        health = response.data;
        wasReady = true;
        break;
      }
      await delay(2_000);
    }
    assert.ok(wasReady, "Harbor must become healthy through its real HTTPS endpoint");
    const info = await api("GET", "/systeminfo");
    assert.equal(info.status, 200);
    assert.ok(object(info.data) && typeof info.data.harbor_version === "string");
    assert.match(info.data.harbor_version, /^v?2\.15\.5(?:[-+].*)?$/u);
    return { owned, address, tls, api, close,
      evidence: { release: harborRelease, upstreamSignatureVerified: true, images, health,
        preexistingImageCount: originalImages.ids.size,
        reusedImages: images.filter(image => originalImages.ids.has(image.digest)),
        runtimeVersion: info.data.harbor_version, dockerVersion, composeVersion, capacity } };
  } catch (error) {
    try { await close(); } catch (cleanup) { throw new AggregateError([error, cleanup], "Harbor setup and cleanup failed"); }
    throw error;
  }
}
