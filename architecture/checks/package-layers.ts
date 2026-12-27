import { isDeepStrictEqual } from "node:util";
import type { ImportExpression } from "oxc-parser";
import type { PackageCatalogEntry } from "./package-policy.mjs";

interface LayerBoundary {
  readonly id: string;
  readonly dependencyMode: "runtime";
  readonly roots: readonly string[];
  readonly entrypoints: readonly string[];
  readonly allow: {
    readonly boundaries: readonly string[];
    readonly packages: readonly string[];
    readonly builtins: readonly string[];
    readonly runtimeReferences: readonly string[];
  };
}

const artifactFeature = "package.extension.node-artifact.feature.verified-artifact";
const artifactSource = "packages/node-artifact/src/features/verified-artifact";

export function isOwnedNodeCatalog(entry: PackageCatalogEntry): boolean {
  return entry.id === "extension.node-catalog" && entry.path === "packages/node-catalog" &&
    entry.package_name === "@extension-foundation/node-catalog" &&
    entry.role === "integration-adapter" && entry.owner_document === "ADR-0017";
}

export function isOwnedArtifactPlanner(entry: PackageCatalogEntry): boolean {
  return entry.id === "extension.artifact-planner" && entry.path === "packages/artifact-planner" &&
    entry.package_name === "@extension-foundation/artifact-planner" &&
    entry.role === "foundation-component" && entry.owner_document === "ADR-0017";
}

/** Exact public dependencies owned by the admitted package features. */
export function ownedFeatureImports(entry: PackageCatalogEntry, feature: string): readonly string[] {
  if (isOwnedNodeCatalog(entry) && feature === "verified-catalog") return ["package.extension.catalog"];
  return isOwnedArtifactPlanner(entry) && feature === "artifact-planning" ? ["package.extension.core"] : [];
}

const plannerExports = {
  ".": { types: "./dist/index.d.ts", import: "./dist/index.js" },
  "./solver.wasm": "./dist/solver.wasm",
};

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** ADR-0017 changes one ordinary scaffold's exact asset/build envelope. */
export function hasOwnedPlannerExports(entry: PackageCatalogEntry, manifest: unknown): boolean {
  return isOwnedArtifactPlanner(entry) && record(manifest) && isDeepStrictEqual(manifest.exports, plannerExports);
}

export function matchesOwnedPlannerScripts(entry: PackageCatalogEntry, actual: unknown, planned: unknown): boolean {
  return isOwnedArtifactPlanner(entry) && record(planned) &&
    planned.build === "tsc --project tsconfig.json --pretty false" &&
    isDeepStrictEqual(actual, { ...planned, build: `${planned.build} && node tooling/build.ts` });
}

export function matchesOwnedPlannerExports(entry: PackageCatalogEntry, actual: unknown, planned: unknown): boolean {
  return isOwnedArtifactPlanner(entry) && isDeepStrictEqual(planned, { ".": plannerExports["."] }) &&
    isDeepStrictEqual(actual, plannerExports);
}

export function matchesOwnedPlannerTsconfig(entry: PackageCatalogEntry, actual: unknown, planned: unknown): boolean {
  return isOwnedArtifactPlanner(entry) && record(planned) && record(planned.compilerOptions) &&
    isDeepStrictEqual(actual, { ...planned, compilerOptions: {
      ...planned.compilerOptions, lib: ["ES2024", "DOM"], types: [],
    } });
}

export function ownedPackageEnvelopeFiles(entry: PackageCatalogEntry): readonly string[] {
  return isOwnedArtifactPlanner(entry) ? ["tooling/build.ts", "solver/Cargo.toml", "solver/Cargo.lock",
    "solver/rust-toolchain.toml", "solver/src/lib.rs", "solver/LICENSE.pubgrub", "solver/LICENSE.semver", "solver/NOTICE"] : [];
}

export function ownedPackageBuildRoots(entry: PackageCatalogEntry): readonly string[] {
  return isOwnedArtifactPlanner(entry) ? [`${entry.path}/tooling`] : [];
}

/** ADR-0016 admits these three internal layers, not arbitrary package exemptions. */
export function ownedPackageLayers(entry: PackageCatalogEntry, feature: string): readonly LayerBoundary[] {
  if (entry.id !== "extension.node-artifact" || entry.path !== "packages/node-artifact" ||
      entry.package_name !== "@extension-foundation/node-artifact" ||
      entry.role !== "integration-adapter" || entry.owner_document !== "ADR-0016" ||
      feature !== "verified-artifact") return [];
  const kernel = `${artifactFeature}.kernel`;
  const layer = (name: string, files: readonly string[], boundaries: readonly string[],
    builtins: readonly string[], runtimeReferences: readonly string[] = []): LayerBoundary => ({
    id: `${artifactFeature}.${name}`, dependencyMode: "runtime",
    roots: files.map(file => `${artifactSource}/${file}`),
    entrypoints: files.map(file => `${artifactSource}/${file}`),
    allow: { boundaries, packages: [], builtins, runtimeReferences },
  });
  return [
    layer("kernel", ["contracts.ts", "manifest.ts"], [], []),
    layer("io", ["native.ts", "staging.ts"], [kernel], ["node:child_process", "node:crypto", "node:fs", "node:fs/promises", "node:path"]),
    layer("evaluation", ["evaluate.ts"], [kernel], ["node:buffer", "node:crypto"], ["dynamic"]),
  ];
}

export function validateOwnedPackageLayers(entry: PackageCatalogEntry, feature: string,
  actualBoundaries: readonly unknown[]): readonly string[] {
  const errors: string[] = [];
  for (const expected of ownedPackageLayers(entry, feature)) {
    const actual = actualBoundaries.filter(value => typeof value === "object" && value !== null &&
      "id" in value && value.id === expected.id);
    if (actual.length !== 1 || !isDeepStrictEqual(actual.at(0), expected)) {
      errors.push(`${expected.id}: requires the exact ADR-0016 internal layer and dependency permissions`);
    }
  }
  return errors;
}

/** The shared analyzer requires disjoint source roots, even for internal layers. */
export function featureBoundaryRoots(entry: PackageCatalogEntry, feature: string): readonly string[] {
  const root = `${entry.path}/src/features/${feature}`;
  return ownedPackageLayers(entry, feature).length === 0 ? [root] : [`${root}/index.ts`, `${root}/verify.ts`];
}

export function hasOwnedNodeCompilerBase(entry: PackageCatalogEntry, input: unknown): boolean {
  return (ownedPackageLayers(entry, "verified-artifact").length !== 0 || isOwnedNodeCatalog(entry)) && isDeepStrictEqual(input, {
    extends: "./tsconfig.json", compilerOptions: { types: ["node"] },
  });
}

/** Native unit controls stay with their package, outside portable test discovery. */
export function ownedPackageQualificationRoots(entry: PackageCatalogEntry): readonly string[] {
  return ownedPackageLayers(entry, "verified-artifact").length === 0 ? [] : [`${entry.path}/qualification`];
}

function literal(node: unknown, value: string): boolean {
  return typeof node === "object" && node !== null && "type" in node && node.type === "Literal" &&
    "value" in node && node.value === value;
}

function member(node: unknown, property: string): node is {
  readonly type: "MemberExpression"; readonly object: unknown;
} {
  return typeof node === "object" && node !== null && "type" in node && node.type === "MemberExpression" &&
    "computed" in node && node.computed === false && "optional" in node && node.optional === false &&
    "object" in node && "property" in node && typeof node.property === "object" && node.property !== null &&
    "type" in node.property && node.property.type === "Identifier" && "name" in node.property &&
    node.property.name === property;
}

function call(node: unknown): node is { readonly callee: unknown; readonly arguments: readonly unknown[] } {
  return typeof node === "object" && node !== null && "type" in node && node.type === "CallExpression" &&
    "optional" in node && node.optional === false && "callee" in node && "arguments" in node &&
    Array.isArray(node.arguments);
}

function identifier(node: unknown, name: string): boolean {
  return typeof node === "object" && node !== null && "type" in node && node.type === "Identifier" &&
    "name" in node && node.name === name;
}

/**
 * Model one explicit captured-data evaluation edge using the existing Oxc facts.
 * Signature, closure and current-authority semantics are exercised by the packed
 * qualification; this structural guard is not a hostile-code security boundary.
 */
export function permitsCapturedArtifactEvaluation(entry: PackageCatalogEntry, path: string,
  imports: readonly ImportExpression[]): boolean {
  if (ownedPackageLayers(entry, "verified-artifact").length === 0 ||
      path !== "src/features/verified-artifact/evaluate.ts" || imports.length !== 1) return false;
  const expression = imports.at(0);
  if (expression === undefined || expression.options !== null || expression.source.type !== "TemplateLiteral") return false;
  const { quasis, expressions } = expression.source;
  if (quasis.length !== 3 || expressions.length !== 2 ||
      quasis.at(0)?.value.cooked !== "data:text/javascript;base64," ||
      quasis.at(1)?.value.cooked !== "#" || quasis.at(2)?.value.cooked !== "" ||
      !identifier(expressions.at(1), "evaluationId")) return false;
  const encoding = expressions.at(0);
  if (!call(encoding) || encoding.arguments.length !== 1 || !literal(encoding.arguments.at(0), "base64") ||
      !member(encoding.callee, "toString")) return false;
  const capture = encoding.callee.object;
  return call(capture) && capture.arguments.length === 2 &&
    identifier(capture.arguments.at(0), "source") && literal(capture.arguments.at(1), "utf8") &&
    member(capture.callee, "from") && identifier(capture.callee.object, "Buffer");
}

/** Existing explicit-consent disposable trial route: captured bytes, never a path resolver. */
export function permitsTrialByteEvaluation(entry: PackageCatalogEntry, path: string,
  imports: readonly ImportExpression[]): boolean {
  if (entry.id !== "extension.host" || entry.path !== "packages/host" ||
      entry.package_name !== "@extension-foundation/host" || entry.role !== "foundation-component" ||
      entry.owner_document !== "ADR-0024" || path !== "src/trial/load-bytes.ts" || imports.length !== 1) return false;
  const expression = imports.at(0);
  if (expression === undefined || expression.options !== null || expression.source.type !== "TemplateLiteral") return false;
  const { quasis, expressions } = expression.source;
  if (quasis.length !== 3 || expressions.length !== 2 ||
      quasis.at(0)?.value.cooked !== "data:text/javascript;base64," ||
      quasis.at(1)?.value.cooked !== "#" || quasis.at(2)?.value.cooked !== "" ||
      !identifier(expressions.at(1), "identity")) return false;
  const encoding = expressions.at(0);
  if (!call(encoding) || encoding.arguments.length !== 1 || !literal(encoding.arguments.at(0), "base64") ||
      !member(encoding.callee, "toString")) return false;
  const capture = encoding.callee.object;
  return call(capture) && capture.arguments.length === 1 && identifier(capture.arguments.at(0), "bytes") &&
    member(capture.callee, "from") && identifier(capture.callee.object, "Buffer");
}
