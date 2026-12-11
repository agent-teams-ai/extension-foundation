import assert from "node:assert/strict";
import { createPublicKey } from "node:crypto";
import { chmod, mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { arch, platform } from "node:process";
import { runFile, runNativeFile, selectedTools, sha256 } from "./native-tools.ts";

export interface SignedFixture {
  readonly repository: string;
  readonly digest: `sha256:${string}`;
  readonly transport: "https" | "loopback-http";
  readonly registryConfig: string;
  readonly signatureBytes: readonly number[];
  readonly trustedPublisher: {
    readonly id: string;
    readonly publicKeyPem: string;
    readonly keyDigest: `sha256:${string}`;
  };
  readonly expected: { readonly target: string; readonly scope: string; readonly contract: string; readonly revision: number; readonly loader: string };
}

export interface PublicationRegistry {
  readonly repository: string;
  readonly transport: SignedFixture["transport"];
  readonly registryConfig: string;
  readonly caFile?: string;
  readonly environment?: NodeJS.ProcessEnv;
}

/** Child processes receive credential-file paths, never the Actions token. */
export function artifactEnvironment(environment: NodeJS.ProcessEnv = process.env): NodeJS.ProcessEnv {
  const result = { ...environment };
  delete result.GITHUB_TOKEN;
  delete result.GH_TOKEN;
  return result;
}

/** The same real ORAS/Cosign publisher for Distribution, GHCR and Harbor. */
export async function createArtifactPublisher(
  directory: string, tools: Pick<Awaited<ReturnType<typeof selectedTools>>, "oras" | "cosign">, registry: PublicationRegistry,
) {
  const { repository, transport, registryConfig } = registry;
  const environment = artifactEnvironment(registry.environment);
  const options = { timeout: 30_000, maxBuffer: 1024 * 1024, env: environment };
  const keyPrefix = join(directory, "publisher");
  const signing = join(directory, "signing.json");
  await runFile(tools.cosign.path, ["generate-key-pair", "--output-key-prefix", keyPrefix],
    { ...options, env: { ...environment, COSIGN_PASSWORD: "" } });
  await chmod(`${keyPrefix}.key`, 0o600);
  await runFile(tools.cosign.path, ["signing-config", "create", "--out", signing], options);
  const publicKeyPem = await readFile(`${keyPrefix}.pub`, "utf8");
  const trustedPublisher = { id: "publisher/fixture", publicKeyPem,
    keyDigest: sha256(createPublicKey(publicKeyPem).export({ type: "spki", format: "der" })) };
  const expected = { target: `node/${platform}/${arch}`, scope: "example/publishing", contract: "document/export", revision: 3, loader: "document-export-v3" };
  const flags = [...(transport === "loopback-http" ? ["--plain-http"] : []),
    ...(registry.caFile === undefined ? [] : ["--ca-file", registry.caFile]), "--registry-config", registryConfig];
  const publish = async (name: string, source: string, annotations: Readonly<Record<string, string>> = {},
    rewriteManifest?: (source: string) => string, assetContent = '{"prefix":"Published"}', releaseManifest?: string): Promise<SignedFixture> => {
    const candidate = join(directory, name);
    await mkdir(join(candidate, "data"), { recursive: true });
    await writeFile(join(candidate, "entry.mjs"), source);
    await writeFile(join(candidate, "data", "labels.json"), assetContent);
    if (releaseManifest !== undefined) await writeFile(join(candidate, "data", "release.json"), releaseManifest);
    const metadata = {
      "dev.extension-foundation.target": expected.target,
      "dev.extension-foundation.scope": expected.scope,
      "dev.extension-foundation.contract": expected.contract,
      "dev.extension-foundation.revision": String(expected.revision),
      "dev.extension-foundation.loader": expected.loader,
      "dev.extension-foundation.publisher": trustedPublisher.id,
      "dev.extension-foundation.entry": "entry.mjs",
      ...annotations,
    };
    await runFile(tools.oras.path, ["push", ...flags, "--artifact-type", "application/vnd.extension-foundation.esm-bundle.v1",
      ...Object.entries(metadata).flatMap(([key, value]) => ["--annotation", `${key}=${value}`]),
      `${repository}:${name}`, "entry.mjs:text/javascript", "data/labels.json:application/octet-stream",
      ...(releaseManifest === undefined ? [] : ["data/release.json:application/octet-stream"])],
    { ...options, cwd: candidate });
    const manifest = join(candidate, "manifest.json");
    if (rewriteManifest !== undefined) {
      const initial = await runFile(tools.oras.path, ["manifest", "fetch", ...flags, `${repository}:${name}`], options);
      await writeFile(manifest, rewriteManifest(initial.stdout));
      await runFile(tools.oras.path, ["manifest", "push", ...flags, "--media-type", "application/vnd.oci.image.manifest.v1+json",
        `${repository}:${name}`, manifest], options);
    }
    const resolved = await runFile(tools.oras.path, ["resolve", ...flags, `${repository}:${name}`], options);
    const identity = resolved.stdout.trim();
    assert.match(identity, /^sha256:[a-f0-9]{64}$/u);
    const fetched = await runNativeFile(tools.oras.path, ["manifest", "fetch", ...flags, `${repository}@${identity}`],
      { ...options, encoding: "buffer" });
    const digest = sha256(fetched.stdout);
    assert.equal(digest, identity);
    const bundle = join(candidate, "signature.json");
    await writeFile(manifest, fetched.stdout);
    await runFile(tools.cosign.path, ["sign-blob", "--yes", "--key", `${keyPrefix}.key`, "--signing-config", signing,
      "--bundle", bundle, manifest], { ...options, env: { ...environment, COSIGN_PASSWORD: "" } });
    return { repository, digest, transport, registryConfig,
      signatureBytes: [...await readFile(bundle)], trustedPublisher, expected };
  };
  return { publish };
}
