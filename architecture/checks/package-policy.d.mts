import type { PackageCatalogEntry, PackagePolicyEntry } from "./package-policy/catalog-policy.mjs";
export type { PackageCatalogEntry, PackagePolicyEntry } from "./package-policy/catalog-policy.mjs";

export const CONFORMANCE_VERSION: RegExp;

/** Typed boundary for the existing repository-owned JavaScript policy loader. */
export interface PackagePolicy {
  readonly allowedRoles: ReadonlySet<string>;
  readonly catalog: unknown;
  readonly entries: readonly PackagePolicyEntry[];
  readonly entriesById: ReadonlyMap<string, PackagePolicyEntry>;
  readonly entriesByPath: ReadonlyMap<string, PackagePolicyEntry>;
  readonly errors: readonly string[];
}

export interface PackageOwnerPolicy {
  readonly packageId: string;
  readonly packageName: string;
  readonly packagePath: string;
  readonly semanticClassification: "ordinary-library" | "foundation-module-semantics";
}

export function loadPackagePolicy(root: string): Promise<PackagePolicy>;
export function requireValidPackagePolicy(root: string): Promise<PackagePolicy>;
export function createDocsOwnerResolver(root: string): (id: string) => Promise<unknown>;
export function packageOwnerPolicy(entry: PackageCatalogEntry, owner: unknown): PackageOwnerPolicy | undefined;
