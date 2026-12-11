import {
  catalogByteLimit, CatalogRefusal, isDigest, isIdentity, isNamespacePath, isPublisherReference,
  type CatalogCheckpoint, type CatalogFacts, type CatalogQuery, type CatalogRelease, type CatalogSnapshot,
} from "./contracts.ts";

function record(value: unknown, keys: readonly string[]): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value) ||
      Object.keys(value).length !== keys.length || !keys.every(key => Object.hasOwn(value, key))) {
    throw new CatalogRefusal("invalid-catalog");
  }
  return value as Record<string, unknown>;
}

function timestamp(value: unknown): value is string {
  return typeof value === "string" && value.length === 24 &&
    Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value;
}

function release(value: unknown): CatalogRelease {
  const item = record(value, ["extensionId", "namespacePath", "publisherId", "releaseVersion", "repository", "digest", "status"]);
  if (!isIdentity(item.extensionId) || !isNamespacePath(item.namespacePath) || !isPublisherReference(item.publisherId) ||
      typeof item.releaseVersion !== "string" || !/^[0-9A-Za-z.+-]{1,64}$/.test(item.releaseVersion) ||
      typeof item.repository !== "string" || !/^[a-z0-9][a-z0-9./:_-]{0,255}$/.test(item.repository) ||
      !isDigest(item.digest) || typeof item.status !== "string" ||
      !["active", "deprecated", "yanked", "quarantined", "revoked"].includes(item.status)) {
    throw new CatalogRefusal("invalid-catalog");
  }
  return Object.freeze({
    extensionId: item.extensionId, namespacePath: Object.freeze([...item.namespacePath]), publisherId: item.publisherId,
    releaseVersion: item.releaseVersion, repository: item.repository, digest: item.digest,
    status: item.status as CatalogRelease["status"],
  });
}

// This is payload validation, not a signature verifier. Its caller must first
// obtain these exact bytes and their digest through the selected TUF authority.
export function parseCatalogSnapshot(
  bytes: Uint8Array, authorityId: string, contentDigest: string,
  previous: CatalogCheckpoint | undefined, now: Date,
): CatalogFacts {
  if (bytes.byteLength > catalogByteLimit) throw new CatalogRefusal("catalog-too-large");
  let encoded: string;
  let value: unknown;
  try {
    // Every admitted schema-1 string has an ASCII grammar. Reject non-ASCII
    // bytes (including BOM and invalid UTF-8) before parsing; no platform text
    // codec or DOM/Node ambient types enter this portable package.
    if (bytes.some(byte => byte > 0x7f)) throw new CatalogRefusal("invalid-catalog");
    encoded = Array.from(bytes, byte => String.fromCharCode(byte)).join("");
    value = JSON.parse(encoded);
  } catch (cause) { throw new CatalogRefusal("invalid-catalog", cause); }
  const item = record(value, ["schemaVersion", "authorityId", "version", "createdAt", "expiresAt", "releases"]);
  if (item.schemaVersion !== 1 || !isIdentity(item.authorityId) ||
      typeof item.version !== "number" || !Number.isSafeInteger(item.version) || item.version <= 0 ||
      !timestamp(item.createdAt) || !timestamp(item.expiresAt) ||
      !Array.isArray(item.releases) || item.releases.length > 128 || !isDigest(contentDigest)) {
    throw new CatalogRefusal("invalid-catalog");
  }
  const releases = item.releases.map(release);
  if (new Set(releases.map(entry => entry.extensionId)).size !== releases.length) throw new CatalogRefusal("invalid-catalog");
  // Closed, bounded shape checked first; canonical bytes also reject duplicate
  // JSON keys without introducing a second generic JSON parser.
  // All admitted strings are ASCII and every field has a closed grammar. An
  // explicit schema-1 projection in key order preserves canonical-byte equality
  // without a generic serializer or a TUF dependency in this portable boundary.
  const canonical = JSON.stringify({
    authorityId: item.authorityId, createdAt: item.createdAt, expiresAt: item.expiresAt,
    releases: releases.map(entry => ({
      digest: entry.digest, extensionId: entry.extensionId, namespacePath: entry.namespacePath,
      publisherId: entry.publisherId, releaseVersion: entry.releaseVersion,
      repository: entry.repository, status: entry.status,
    })),
    schemaVersion: 1, version: item.version,
  });
  if (canonical !== encoded) throw new CatalogRefusal("invalid-catalog");
  if (item.authorityId !== authorityId) throw new CatalogRefusal("wrong-authority");
  const instant = now.getTime();
  if (!Number.isFinite(instant)) throw new CatalogRefusal("invalid-clock");
  if (Date.parse(item.createdAt) > instant || Date.parse(item.expiresAt) <= instant ||
      Date.parse(item.createdAt) >= Date.parse(item.expiresAt)) throw new CatalogRefusal("catalog-not-current");
  if (previous) {
    if (previous.authorityId !== authorityId || !Number.isSafeInteger(previous.version) || previous.version <= 0 ||
        !isDigest(previous.contentDigest)) throw new CatalogRefusal("wrong-checkpoint");
    if (item.version < previous.version) throw new CatalogRefusal("catalog-rollback");
    if (item.version === previous.version && contentDigest !== previous.contentDigest) throw new CatalogRefusal("catalog-equivocation");
  }
  const snapshot: CatalogSnapshot = Object.freeze({
    schemaVersion: 1, authorityId: item.authorityId, version: item.version,
    createdAt: item.createdAt, expiresAt: item.expiresAt, releases: Object.freeze(releases),
  });
  return Object.freeze({ snapshot, checkpoint: Object.freeze({ authorityId, version: item.version, contentDigest }) });
}

export function selectCatalogRelease(facts: CatalogFacts, query: CatalogQuery): CatalogRelease {
  const found = facts.snapshot.releases.find(entry => entry.extensionId === query.extensionId);
  if (!found) throw new CatalogRefusal("release-not-found");
  if (found.namespacePath.length !== query.namespacePath.length ||
      !found.namespacePath.every((id, index) => id === query.namespacePath.at(index))) throw new CatalogRefusal("wrong-namespace");
  if (found.status === "revoked") throw new CatalogRefusal("release-revoked");
  if (found.status === "yanked") throw new CatalogRefusal("release-yanked");
  if (found.status === "quarantined") throw new CatalogRefusal("release-quarantined");
  return found; // Discovery facts only: artifact verification and grants remain separate.
}
