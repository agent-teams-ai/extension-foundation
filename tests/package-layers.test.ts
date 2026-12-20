import assert from "node:assert/strict";
import test from "node:test";
import {
  hasOwnedNodeCompilerBase, hasOwnedPlannerExports, isOwnedArtifactPlanner, isOwnedNodeCatalog,
  matchesOwnedPlannerExports, matchesOwnedPlannerScripts, matchesOwnedPlannerTsconfig, ownedFeatureImports,
  ownedPackageBuildRoots, ownedPackageEnvelopeFiles, ownedPackageLayers, ownedPackageQualificationRoots,
  permitsCapturedArtifactEvaluation, validateOwnedPackageLayers,
} from "../architecture/checks/package-layers.ts";
import { analyzeSource } from "../architecture/checks/source-safety.mjs";
import type { PackageCatalogEntry } from "../architecture/checks/package-policy.mjs";

const entry: PackageCatalogEntry = {
  id: "extension.node-artifact", path: "packages/node-artifact", package_name: "@extension-foundation/node-artifact",
  role: "integration-adapter", owner_document: "ADR-0016",
};
const path = "src/features/verified-artifact/evaluate.ts";
const source = 'await import(`data:text/javascript;base64,${Buffer.from(source, "utf8").toString("base64")}#${evaluationId}`);';
const imports = (text: string) => analyzeSource(path, text).dynamicModuleImports;

test("only the exact owned adapter has a closed evaluation and filesystem layer", () => {
  const layers = ownedPackageLayers(entry, "verified-artifact");
  assert.equal(layers.length, 3);
  assert.deepEqual(ownedPackageQualificationRoots(entry), ["packages/node-artifact/qualification"]);
  assert.deepEqual(validateOwnedPackageLayers(entry, "verified-artifact", layers), []);
  assert.equal(validateOwnedPackageLayers(entry, "verified-artifact", layers.slice(0, 2)).length, 1);
  const changed = layers.map(layer => ({ ...layer, allow: { ...layer.allow, packages: ["unowned"] } }));
  assert.equal(validateOwnedPackageLayers(entry, "verified-artifact", changed).length, 3);
  for (const altered of [{ ...entry, owner_document: "ADR-0002" }, { ...entry, role: "foundation-component" },
    { ...entry, path: "packages/other" }, { ...entry, id: "extension.core" }]) {
    assert.deepEqual(ownedPackageLayers(altered, "verified-artifact"), []);
    assert.deepEqual(ownedPackageQualificationRoots(altered), []);
    assert.equal(permitsCapturedArtifactEvaluation(altered, path, imports(source)), false);
  }
});

test("captured data evaluation never gives other loaders or files permission", () => {
  assert.equal(permitsCapturedArtifactEvaluation(entry, path, imports(source)), true);
  assert.ok(analyzeSource(path, source).errors.includes("dynamic module loading"));
  assert.equal(permitsCapturedArtifactEvaluation(entry, "src/features/verified-artifact/verify.ts", imports(source)), false);
  for (const rejected of ['await import(url);', 'await import("node:fs");', source + source,
    source.replace("data:text/javascript;base64,", "file:"), source.replace('"base64"', '"hex"'),
    source.replace("Buffer.from", "Other.from"), source.replace("evaluationId", "callerUrl"),
    source.replace(".from(", '["from"](')]) {
    assert.equal(permitsCapturedArtifactEvaluation(entry, path, imports(rejected)), false, rejected);
  }
});

test("Node ambient compilation belongs only to the selected adapter and cannot inject other type packages", () => {
  const base = { extends: "./tsconfig.json", compilerOptions: { types: ["node"] } };
  assert.equal(hasOwnedNodeCompilerBase(entry, base), true);
  assert.equal(hasOwnedNodeCompilerBase({ ...entry, id: "extension.core" }, base), false);
  for (const invalid of [null, {}, { ...base, extends: "./other.json" },
    { ...base, files: ["other.ts"] }, { ...base, compilerOptions: { types: ["node", "jest"] } }]) {
    assert.equal(hasOwnedNodeCompilerBase(entry, invalid), false);
  }
});

const catalog: PackageCatalogEntry = {
  id: "extension.node-catalog", path: "packages/node-catalog", package_name: "@extension-foundation/node-catalog",
  role: "integration-adapter", owner_document: "ADR-0017",
};
const planner: PackageCatalogEntry = {
  id: "extension.artifact-planner", path: "packages/artifact-planner", package_name: "@extension-foundation/artifact-planner",
  role: "foundation-component", owner_document: "ADR-0017",
};

test("the catalog adapter gets Node types and one portable public dependency without an evaluation exception", () => {
  const base = { extends: "./tsconfig.json", compilerOptions: { types: ["node"] } };
  assert.equal(isOwnedNodeCatalog(catalog), true);
  assert.equal(hasOwnedNodeCompilerBase(catalog, base), true);
  assert.deepEqual(ownedFeatureImports(catalog, "verified-catalog"), ["package.extension.catalog"]);
  assert.deepEqual(ownedFeatureImports(catalog, "other"), []);
  assert.deepEqual(ownedPackageLayers(catalog, "verified-artifact"), []);
  assert.equal(permitsCapturedArtifactEvaluation(catalog, path, imports(source)), false);
  for (const altered of [{ ...catalog, owner_document: "ADR-0016" }, { ...catalog, path: "packages/catalog" },
    { ...catalog, role: "foundation-component" }, { ...catalog, package_name: "@extension-foundation/other" }]) {
    assert.equal(isOwnedNodeCatalog(altered), false);
    assert.equal(hasOwnedNodeCompilerBase(altered, base), false);
    assert.deepEqual(ownedFeatureImports(altered, "verified-catalog"), []);
  }
});

test("only the accepted planner can add its exact WASM asset, build and portable type libraries", () => {
  const exports = { ".": { types: "./dist/index.d.ts", import: "./dist/index.js" } };
  const withAsset = { ...exports, "./solver.wasm": "./dist/solver.wasm" };
  const scripts = { build: "tsc --project tsconfig.json --pretty false", test: "node --test --test-concurrency=1" };
  const withBuild = { ...scripts, build: scripts.build + " && node tooling/build.ts" };
  const config = { extends: "../../tsconfig.json", compilerOptions: { outDir: "dist", rootDir: "src" } };
  const withTypes = { ...config, compilerOptions: { ...config.compilerOptions, lib: ["ES2024", "DOM"], types: [] } };
  assert.equal(isOwnedArtifactPlanner(planner), true);
  assert.equal(hasOwnedPlannerExports(planner, { exports: withAsset }), true);
  assert.equal(matchesOwnedPlannerExports(planner, withAsset, exports), true);
  assert.equal(matchesOwnedPlannerScripts(planner, withBuild, scripts), true);
  assert.equal(matchesOwnedPlannerTsconfig(planner, withTypes, config), true);
  assert.deepEqual(ownedPackageBuildRoots(planner), ["packages/artifact-planner/tooling"]);
  assert.ok(ownedPackageEnvelopeFiles(planner).includes("tooling/build.ts"));
  assert.ok(!ownedPackageEnvelopeFiles(planner).includes("build.ts"));
  assert.ok(!ownedPackageEnvelopeFiles(planner).includes("tooling/other.ts"));
  assert.ok(ownedPackageEnvelopeFiles(planner).includes("solver/Cargo.lock"));
  assert.ok(!ownedPackageEnvelopeFiles(planner).includes("solver/other.rs"));
  assert.ok(!ownedPackageEnvelopeFiles(planner).includes("install.ts"));
  for (const altered of [{ ...planner, id: "extension.catalog" }, { ...planner, owner_document: "ADR-0016" },
    { ...planner, path: "packages/other" }, { ...planner, role: "integration-adapter" },
    { ...planner, package_name: "@extension-foundation/other" }]) {
    assert.equal(hasOwnedPlannerExports(altered, { exports: withAsset }), false);
    assert.equal(matchesOwnedPlannerExports(altered, withAsset, exports), false);
    assert.equal(matchesOwnedPlannerScripts(altered, withBuild, scripts), false);
    assert.equal(matchesOwnedPlannerTsconfig(altered, withTypes, config), false);
    assert.deepEqual(ownedPackageEnvelopeFiles(altered), []);
    assert.deepEqual(ownedPackageBuildRoots(altered), []);
  }
  for (const invalid of [exports, { ...withAsset, "./extra.wasm": "./dist/extra.wasm" },
    { ...withAsset, "./solver.wasm": "./src/solver.wasm" }, { ...withAsset, "./*": "./dist/*" }]) {
    assert.equal(hasOwnedPlannerExports(planner, { exports: invalid }), false);
    assert.equal(matchesOwnedPlannerExports(planner, invalid, exports), false);
  }
  for (const invalid of [scripts, { ...withBuild, postinstall: "node tooling/build.ts" },
    { ...withBuild, build: scripts.build + " && node build.ts" },
    { ...withBuild, build: scripts.build + " && node another.ts" }]) {
    assert.equal(matchesOwnedPlannerScripts(planner, invalid, scripts), false);
  }
  for (const invalid of [config, { ...withTypes, compilerOptions: { ...withTypes.compilerOptions, types: ["node"] } },
    { ...withTypes, include: ["../../outside.ts"] }, { ...withTypes, extends: "../../tsconfig.node-adapter.json" }]) {
    assert.equal(matchesOwnedPlannerTsconfig(planner, invalid, config), false);
  }
});

test("only the owned planner feature can consume the canonical Core operation contract", () => {
  assert.deepEqual(ownedFeatureImports(planner, "artifact-planning"), ["package.extension.core"]);
  assert.deepEqual(ownedFeatureImports(planner, "other"), []);
  for (const altered of [{ ...planner, owner_document: "ADR-0016" }, { ...planner, path: "packages/core" },
    { ...planner, role: "integration-adapter" }, { ...planner, package_name: "@extension-foundation/other" }]) {
    assert.deepEqual(ownedFeatureImports(altered, "artifact-planning"), []);
  }
});
