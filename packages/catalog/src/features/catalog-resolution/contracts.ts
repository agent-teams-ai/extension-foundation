// Private ordinary-library contracts. These discovery facts confer no artifact
// trust or Host grants. Namespace paths contain immutable IDs, not aliases.
export interface CatalogQuery {
  readonly extensionId: string;
  readonly namespacePath: readonly string[];
}

export interface CatalogSourceDescriptor {
  readonly authorityId: string;
  readonly metadataUrl: string;
  readonly targetsUrl: string;
  readonly bootstrapRootDigest: string;
}

export interface CatalogRoutes {
  readonly sources: readonly CatalogSourceDescriptor[];
  readonly exact: readonly { readonly extensionId: string; readonly authorityId: string }[];
  readonly namespaces: readonly { readonly namespacePath: readonly string[]; readonly authorityId: string }[];
  readonly defaultAuthorityId?: string;
}

export interface CatalogRelease extends CatalogQuery {
  readonly publisherId: string;
  readonly releaseVersion: string;
  readonly repository: string;
  readonly digest: string;
  readonly status: "active" | "deprecated" | "yanked" | "quarantined" | "revoked";
}

export interface CatalogSnapshot {
  readonly schemaVersion: 1;
  readonly authorityId: string;
  readonly version: number;
  readonly createdAt: string;
  readonly expiresAt: string;
  readonly releases: readonly CatalogRelease[];
}

// A caller-owned accepted checkpoint, separate from TUF's metadata cache.
// Its persistence, backup/restore and cross-process exclusion are not EF services.
export interface CatalogCheckpoint {
  readonly authorityId: string;
  readonly version: number;
  readonly contentDigest: string;
}

export interface CatalogFacts {
  readonly snapshot: CatalogSnapshot;
  readonly checkpoint: CatalogCheckpoint;
}

export type CatalogFailure =
  | "invalid-route" | "ambiguous-authority" | "unassigned-authority"
  | "invalid-source" | "wrong-bootstrap-root" | "wrong-cache-authority"
  | "cache-already-initialized"
  | "trust-verification-failed" | "catalog-target-missing" | "catalog-too-large"
  | "invalid-catalog" | "wrong-authority" | "invalid-clock" | "catalog-not-current"
  | "catalog-rollback" | "catalog-equivocation" | "wrong-checkpoint"
  | "release-not-found" | "wrong-namespace" | "release-yanked"
  | "release-quarantined" | "release-revoked" | "invalid-bundle";

export class CatalogRefusal extends Error {
  readonly reason: CatalogFailure;
  constructor(reason: CatalogFailure, cause?: unknown) {
    super(reason, cause === undefined ? undefined : { cause });
    this.name = "CatalogRefusal";
    this.reason = reason;
  }
}

export const catalogTarget = "catalog.json";
export const catalogByteLimit = 65_536;
export const isIdentity = (value: unknown): value is string =>
  typeof value === "string" && /^[A-Za-z][A-Za-z0-9._:-]{0,127}$/.test(value);
// Keep the admitted artifact publisher grammar without broadening catalog IDs.
// Source: packages/node-artifact/src/features/verified-artifact/manifest.ts.
export const isPublisherReference = (value: unknown): value is string =>
  typeof value === "string" && /^[a-zA-Z0-9][a-zA-Z0-9._/-]{0,191}$/.test(value);
export const isDigest = (value: unknown): value is string =>
  typeof value === "string" && /^sha256:[0-9a-f]{64}$/.test(value);
export const isNamespacePath = (value: unknown): value is readonly string[] =>
  Array.isArray(value) && value.length > 0 && value.length <= 8 && value.every(isIdentity) &&
  new Set(value).size === value.length;

/** Validate the shared identity fields before an adapter performs any I/O. */
export function assertCatalogSource(source: CatalogSourceDescriptor): void {
  if (!isIdentity(source.authorityId) || !isDigest(source.bootstrapRootDigest) ||
      typeof source.metadataUrl !== "string" || typeof source.targetsUrl !== "string" ||
      source.metadataUrl.length > 2_048 || source.targetsUrl.length > 2_048) {
    throw new CatalogRefusal("invalid-source");
  }
}
