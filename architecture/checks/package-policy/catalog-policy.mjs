import { platformLayoutErrors } from "./platform-surfaces.ts";

export const CATALOG_PATH = "architecture/package-catalog.json";
export const PACKAGE_POLICY_CATALOG_PATH = "architecture/package-policy-catalog.json";
export const PACKAGE_POLICY_ENTRY_KEYS = Object.freeze(["features", "policy", "released"]);
export const PACKAGE_POLICIES = Object.freeze(["library", "platform"]);
export const SEMANTIC_CLASSIFICATIONS = Object.freeze([
  "ordinary-library",
  "foundation-module-semantics",
]);
export const SCAFFOLDING_POLICY_PATH = "architecture/foundation/scaffolding.yaml";
export const MATERIALIZATION_PLAN_DIRECTORY = "architecture/scaffolding-plans";
export const CATALOG_ROOT_KEYS = Object.freeze(["packages", "version"]);
export const CATALOG_ENTRY_KEYS = Object.freeze([
  "id",
  "owner_document",
  "package_name",
  "path",
  "role",
]);
export const PACKAGE_ID = /^[a-z0-9][a-z0-9.-]*$/;
export const PACKAGE_PATH = /^packages\/[a-z0-9][a-z0-9-]*(?:\/[a-z0-9][a-z0-9-]*)*$/;
export const PACKAGE_NAME = /^@(agent-teams|extension-foundation)\/[a-z0-9][a-z0-9._-]*$/;
export const FEATURE_NAME = /^[a-z0-9][a-z0-9-]*$/;
export const OWNER_DOCUMENT = /^ADR-[0-9]{4}$/;

export function isRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function compareBinary(left, right) {
  return left < right ? -1 : left > right ? 1 : 0;
}

export function hasExactKeys(value, expected) {
  return (
    isRecord(value) &&
    Object.keys(value).sort(compareBinary).join("|") === [...expected].sort(compareBinary).join("|")
  );
}

export function allowedPackageRoles(policy) {
  if (
    !isRecord(policy) ||
    !Array.isArray(policy.compositions) ||
    policy.compositions.length === 0
  ) {
    throw new Error(`${SCAFFOLDING_POLICY_PATH} must declare at least one composition`);
  }
  const roles = new Set();
  for (const composition of policy.compositions) {
    if (!isRecord(composition) || !Array.isArray(composition.targetRoles)) {
      throw new Error(`${SCAFFOLDING_POLICY_PATH} compositions require targetRoles`);
    }
    for (const role of composition.targetRoles) {
      if (typeof role !== "string" || role.length === 0) {
        throw new Error(`${SCAFFOLDING_POLICY_PATH} target roles must be non-empty strings`);
      }
      roles.add(role);
    }
  }
  return roles;
}

export function hasCanonicalPackageRootExports(manifest) {
  const rootExport = manifest?.exports?.["."];
  return (
    hasExactKeys(manifest?.exports, ["."]) &&
    hasExactKeys(rootExport, ["import", "types"]) &&
    rootExport.import === "./dist/index.js" &&
    rootExport.types === "./dist/index.d.ts"
  );
}

/** A platform package may publish several entrypoints, each a typed module built into dist/. */
export function hasDistExports(manifest) {
  const exports = manifest?.exports;
  return (
    isRecord(exports) &&
    Object.keys(exports).length > 0 &&
    Object.values(exports).every(
      (target) =>
        isRecord(target) &&
        typeof target.types === "string" &&
        typeof target.import === "string" &&
        packageExportTargets(target)?.every(
          (path) => path.startsWith("./dist/") && !path.includes("\\") && !path.split("/").includes(".."),
        ) === true,
    )
  );
}

export function pathsOverlap(left, right) {
  return left === right || left.startsWith(`${right}/`) || right.startsWith(`${left}/`);
}

export function encodedPackageId(entry) {
  return [...entry.id]
    .map((character) => {
      if (character === ".") {
        return "-dot-";
      }
      if (character === "-") {
        return "-dash-";
      }
      return character;
    })
    .join("");
}

export function materializationPlanPath(entry) {
  return `${MATERIALIZATION_PLAN_DIRECTORY}/${encodedPackageId(entry)}.json`;
}

function policyLineErrors(id, line) {
  if (!hasExactKeys(line, [...PACKAGE_POLICY_ENTRY_KEYS, ...(Object.hasOwn(line ?? {}, "platformLayout") ? ["platformLayout"] : [])])) {
    return [`${PACKAGE_POLICY_CATALOG_PATH}: ${id} must contain exactly ${PACKAGE_POLICY_ENTRY_KEYS.join(", ")}`];
  }
  const errors = [];
  if (!PACKAGE_POLICIES.includes(line.policy)) {
    errors.push(`${PACKAGE_POLICY_CATALOG_PATH}: ${id} policy must be ${PACKAGE_POLICIES.join(" or ")}`);
  }
  if (typeof line.released !== "boolean") {
    errors.push(`${PACKAGE_POLICY_CATALOG_PATH}: ${id} released must be a boolean`);
  }
  if (
    !Array.isArray(line.features) ||
    line.features.length === 0 ||
    line.features.some((feature) => typeof feature !== "string" || !FEATURE_NAME.test(feature)) ||
    new Set(line.features).size !== line.features.length
  ) {
    errors.push(`${PACKAGE_POLICY_CATALOG_PATH}: ${id} features must be a non-empty list of unique feature names`);
  }
  errors.push(...platformLayoutErrors(line.platformLayout, line.policy, Array.isArray(line.features) ? line.features : []).map(error => `${PACKAGE_POLICY_CATALOG_PATH}: ${id} ${error}`));
  return errors;
}

/** Joins the Foundation-owned package catalog with this repository's per-package policy lines. */
export function withPackagePolicy(result, policyCatalog) {
  if (!result.rootValid) {
    return result;
  }
  if (
    !hasExactKeys(policyCatalog, CATALOG_ROOT_KEYS) ||
    policyCatalog.version !== 1 ||
    !isRecord(policyCatalog.packages)
  ) {
    result.errors.push(`${PACKAGE_POLICY_CATALOG_PATH} must contain exactly version 1 and a packages object`);
    return { ...result, entries: [], entriesById: new Map(), entriesByPath: new Map() };
  }
  const lines = policyCatalog.packages;
  for (const id of Object.keys(lines).sort(compareBinary)) {
    if (!result.entriesById.has(id)) {
      result.errors.push(`${PACKAGE_POLICY_CATALOG_PATH}: ${id} has no entry in ${CATALOG_PATH}`);
    }
  }
  const entries = [];
  for (const entry of result.entries) {
    if (!Object.hasOwn(lines, entry.id)) {
      result.errors.push(`${entry.id}: missing line in ${PACKAGE_POLICY_CATALOG_PATH}`);
      continue;
    }
    const lineErrors = policyLineErrors(entry.id, lines[entry.id]);
    result.errors.push(...lineErrors);
    if (lineErrors.length === 0) {
      entries.push(Object.freeze({ ...entry, ...lines[entry.id] }));
    }
  }
  return {
    ...result,
    entries,
    entriesById: new Map(entries.map((entry) => [entry.id, entry])),
    entriesByPath: new Map(entries.map((entry) => [entry.path, entry])),
  };
}

export function catalogPolicy(catalog, allowedRoles) {
  const errors = [];
  const entries = [];
  const entriesById = new Map();
  const entriesByPath = new Map();
  const result = {
    allowedRoles,
    catalog,
    entries,
    entriesById,
    entriesByPath,
    errors,
    rootValid: false,
  };

  if (
    !hasExactKeys(catalog, CATALOG_ROOT_KEYS) ||
    catalog.version !== 1 ||
    !Array.isArray(catalog.packages)
  ) {
    errors.push(`${CATALOG_PATH} must contain exactly version 1 and a packages array`);
    return result;
  }
  result.rootValid = true;

  const seen = { id: new Set(), path: new Set(), package_name: new Set() };
  for (const entry of catalog.packages) {
    if (
      !hasExactKeys(entry, CATALOG_ENTRY_KEYS) ||
      CATALOG_ENTRY_KEYS.some((key) => typeof entry[key] !== "string" || entry[key].length === 0)
    ) {
      const entryErrors = [
        `${CATALOG_PATH}: every entry must contain exactly ${CATALOG_ENTRY_KEYS.join(", ")}`,
      ];
      errors.push(...entryErrors);
      continue;
    }
    const entryErrors = [];
    const relationErrors = [];
    if (!PACKAGE_ID.test(entry.id)) {
      entryErrors.push(`${entry.id}: package id is invalid`);
    }
    if (!allowedRoles.has(entry.role)) {
      entryErrors.push(`${entry.id}: unknown role ${entry.role}`);
    }
    if (!PACKAGE_PATH.test(entry.path)) {
      entryErrors.push(`${entry.id}: path must be a normalized directory under packages/`);
    }
    if (!PACKAGE_NAME.test(entry.package_name)) {
      entryErrors.push(`${entry.id}: package_name must use an owned package scope`);
    }
    if (!OWNER_DOCUMENT.test(entry.owner_document)) {
      entryErrors.push(`${entry.id}: owner_document must be an ADR identity`);
    }
    for (const field of Object.keys(seen)) {
      if (seen[field].has(entry[field])) {
        relationErrors.push(`${entry.id}: duplicate ${field} ${entry[field]}`);
      }
      seen[field].add(entry[field]);
    }
    for (const existing of entries) {
      if (pathsOverlap(entry.path, existing.path)) {
        relationErrors.push(`${entry.id}: package path overlaps ${existing.id}`);
      }
    }
    errors.push(...entryErrors, ...relationErrors);
    entries.push(entry);
    entriesById.set(entry.id, entry);
    entriesByPath.set(entry.path, entry);
  }
  return result;
}

export function packageExportTargets(value) {
  if (typeof value === "string") {
    return [value];
  }
  if (Array.isArray(value)) {
    const nested = value.map(packageExportTargets);
    return nested.some((entry) => entry === undefined) ? undefined : nested.flat();
  }
  if (!isRecord(value)) {
    return undefined;
  }
  const nested = Object.values(value).map(packageExportTargets);
  return nested.some((entry) => entry === undefined) ? undefined : nested.flat();
}
