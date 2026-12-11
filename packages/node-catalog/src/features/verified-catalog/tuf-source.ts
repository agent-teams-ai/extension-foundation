import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Updater, type Fetcher } from "tuf-js";
import {
  assertCatalogSource, catalogByteLimit, catalogTarget, CatalogRefusal, parseCatalogSnapshot,
  type CatalogCheckpoint, type CatalogFacts, type CatalogSourceDescriptor,
} from "@extension-foundation/catalog";

import type { CatalogReaderOptions } from "./contracts.ts";

const bindingName = "catalog-authority.json";
export const sha256 = (bytes: Uint8Array): string => "sha256:" + createHash("sha256").update(bytes).digest("hex");

function validateSource(source: CatalogSourceDescriptor): void {
  assertCatalogSource(source);
  for (const address of [source.metadataUrl, source.targetsUrl]) {
    let url: URL;
    try { url = new URL(address); } catch { throw new CatalogRefusal("invalid-source"); }
    if (url.username || url.password || url.search || url.hash ||
        !(url.protocol === "https:" || (url.protocol === "http:" && url.hostname === "127.0.0.1"))) {
      throw new CatalogRefusal("invalid-source");
    }
  }
}

// Explicit first-use bootstrap only. Never call this to repair/reset a previously
// accepted cache. The consumer protects and serializes this directory.
export function bootstrapCatalogCache(source: CatalogSourceDescriptor, metadataDirectory: string, root: Uint8Array): void {
  validateSource(source);
  if (sha256(root) !== source.bootstrapRootDigest) throw new CatalogRefusal("wrong-bootstrap-root");
  mkdirSync(metadataDirectory, { recursive: true });
  if (readdirSync(metadataDirectory).length !== 0) throw new CatalogRefusal("cache-already-initialized");
  writeFileSync(join(metadataDirectory, "root.json"), root, { flag: "wx", mode: 0o600 });
  writeFileSync(join(metadataDirectory, bindingName), JSON.stringify({
    authorityId: source.authorityId, bootstrapRootDigest: source.bootstrapRootDigest,
  }), { flag: "wx", mode: 0o600 });
}

// Internal transport seam for the separately qualified signed-directory import.
// It is not exported by the package; standard TUF verification remains intact.
export interface CatalogTransport {
  readonly fetcher: Fetcher;
  readonly rootRotationCount: number;
}

export async function readCatalogWithTransport(
  options: CatalogReaderOptions, previous?: CatalogCheckpoint, transport?: CatalogTransport,
): Promise<CatalogFacts> {
  const source = Object.freeze({ ...options.source });
  const { metadataDirectory, targetDirectory, now } = options;
  const checkpoint = previous === undefined ? undefined : Object.freeze({ ...previous });
  validateSource(source);
  try {
    const binding: unknown = JSON.parse(readFileSync(join(metadataDirectory, bindingName), "utf8"));
    if (typeof binding !== "object" || binding === null || !("authorityId" in binding) ||
        !("bootstrapRootDigest" in binding) || binding.authorityId !== source.authorityId ||
        binding.bootstrapRootDigest !== source.bootstrapRootDigest) throw new CatalogRefusal("wrong-cache-authority");
  } catch (cause) {
    if (cause instanceof CatalogRefusal) throw cause;
    throw new CatalogRefusal("wrong-cache-authority", cause);
  }
  // No cached-only/offline fallback. A new Updater also gets a fresh fixed TUF
  // wall-clock instant; upstream has no public injected-clock option.
  let bytes: Buffer;
  let digest: string;
  try {
    mkdirSync(targetDirectory, { recursive: true });
    const updater = new Updater({
      metadataDir: metadataDirectory, targetDir: targetDirectory,
      metadataBaseUrl: source.metadataUrl, targetBaseUrl: source.targetsUrl, forceCache: false,
      ...(transport ? { fetcher: transport.fetcher } : {}),
      config: { maxRootRotations: transport?.rootRotationCount ?? 8, maxDelegations: 0, fetchTimeout: 5_000, fetchRetry: false,
        rootMaxLength: 65_536, timestampMaxLength: 16_384, snapshotMaxLength: 65_536, targetsMaxLength: 65_536 },
    });
    await updater.refresh();
    const target = await updater.getTargetInfo(catalogTarget);
    if (!target) throw new CatalogRefusal("catalog-target-missing");
    if (target.length > catalogByteLimit) throw new CatalogRefusal("catalog-too-large");
    if (typeof target.hashes.sha256 !== "string" || !/^[0-9a-f]{64}$/.test(target.hashes.sha256)) {
      throw new CatalogRefusal("invalid-catalog");
    }
    const file = await updater.findCachedTarget(target) ?? await updater.downloadTarget(target);
    bytes = readFileSync(file);
    digest = sha256(bytes);
    // Bind the exact bytes read after the library's file verification too.
    if (digest !== "sha256:" + target.hashes.sha256 || bytes.length !== target.length) throw new CatalogRefusal("invalid-catalog");
  } catch (cause) {
    if (cause instanceof CatalogRefusal) throw cause;
    throw new CatalogRefusal("trust-verification-failed", cause);
  }
  return parseCatalogSnapshot(bytes, source.authorityId, digest, checkpoint, now());
}

