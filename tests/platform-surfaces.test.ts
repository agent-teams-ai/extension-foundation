import assert from "node:assert/strict";
import test from "node:test";
import { permitsTrialByteEvaluation } from "../architecture/checks/package-layers.ts";
import { analyzeSource } from "../architecture/checks/source-safety.mjs";
import {
  platformContractEntrypoints, platformLayoutErrors, platformSurfaceBoundaryErrors,
  platformSurfaceFiles, platformTestEdges,
  type PlatformLayout,
} from "../architecture/checks/package-policy/platform-surfaces.ts";

const layout: PlatformLayout = {
  surfaces: [{ id: "client", role: "contract-only", files: ["src/client/contracts.ts"],
    entrypoints: ["src/client/contracts.ts"], tests: [] }],
  contractFeatures: [{ name: "connections", entrypoints: ["src/features/connections/contracts/messages.ts"] }],
  testDependencies: [],
};
const entry = { id: "extension.host", path: "packages/host", policy: "platform", features: ["connections"], platformLayout: layout };
const closed = { boundaries: [], packages: [], builtins: [], runtimeReferences: [] };
const client = { id: "package.extension.host.client", dependencyMode: "runtime", roots: ["packages/host/src/client/contracts.ts"],
  entrypoints: ["packages/host/src/client/contracts.ts"], allow: closed };
const files = [...client.roots];

test("platform records admit only actual exact source files and contract entrypoints", () => {
  assert.deepEqual(platformLayoutErrors(layout, "platform", entry.features), []);
  assert.deepEqual(platformSurfaceBoundaryErrors(entry, files, [client], []).errors, []);
  assert.deepEqual(platformSurfaceFiles(entry), ["src/client/contracts.ts"]);
  assert.equal(platformSurfaceFiles(entry).includes("src/client/sibling.ts"), false);
  assert.deepEqual(platformContractEntrypoints(entry, "connections"), ["packages/host/src/features/connections/contracts/messages.ts"]);
  assert.equal(platformContractEntrypoints(entry, "unknown"), undefined);
  for (const boundaries of [[], [null], [{ ...client, roots: "packages/host/src/client/contracts.ts" }],
    [{ ...client, allow: { ...closed, boundaries: "untyped" } }], [{ ...client, roots: ["packages/host/src/client"] }],
    [{ ...client, dependencyMode: "development" }], [{ ...client, entrypoints: ["packages/host/src/client/sibling.ts"] }],
    [{ ...client, allow: { ...closed, runtimeReferences: ["dynamic"] } }]]) {
    assert.equal(platformSurfaceBoundaryErrors(entry, files, boundaries, []).errors.length, 1);
  }
  assert.equal(platformSurfaceBoundaryErrors(entry, [], [client], []).errors.length, 1);
});

test("closed platform registry rejects invented roles, directory grants, duplicates and library escape", () => {
  const row = layout.surfaces.at(0);
  assert.ok(row);
  const invalid = [
    { ...layout, extra: true }, { ...layout, surfaces: [{ ...row, id: "client.test" }] }, { ...layout, surfaces: [{ ...row, role: "anything" }] },
    { ...layout, surfaces: [{ id: row.id, role: row.role, files: row.files, entrypoints: row.entrypoints }] },
    { ...layout, surfaces: [{ ...row, files: ["src/client"] }] },
    { ...layout, surfaces: [{ ...row, files: ["src/features/connections/contracts/messages.ts"] }] },
    { ...layout, surfaces: [row, { ...row, id: "other" }] },
    { ...layout, contractFeatures: [{ name: "invented", entrypoints: ["src/features/invented/contracts/a.ts"] }] },
    { ...layout, testDependencies: [{ from: "connections", to: "invented" }] },
  ];
  for (const value of invalid) assert.ok(platformLayoutErrors(value, "platform", entry.features).length > 0);
  assert.ok(platformLayoutErrors(layout, "library", entry.features).length > 0);
});

test("fixed client test role has one actual source owner and stays development-only", () => {
  const row = { id: "client", role: "fixed-feature" as const, files: ["src/client/composition/client.factory.ts"],
    entrypoints: ["src/client/composition/client.factory.ts"], tests: [{ id: "client.test", root: "test/features/client" }] };
  const fixed = { ...entry, platformLayout: { ...layout, surfaces: [row] } };
  const boundary = { ...client, roots: ["packages/host/src/client/composition/client.factory.ts"],
    entrypoints: ["packages/host/src/client/composition/client.factory.ts"] };
  const testBoundary = { id: "package.extension.host.client.test", dependencyMode: "development",
    roots: ["packages/host/test/features/client"], entrypoints: [], allow: { ...closed, boundaries: [client.id] } };
  const actual = [...boundary.roots, "packages/host/test/features/client/lifetime.test.ts"];
  assert.deepEqual(platformSurfaceBoundaryErrors(fixed, actual, [boundary, testBoundary], [client.id]).errors, []);
  for (const tests of [[], [{ ...testBoundary, dependencyMode: "runtime" }], [{ ...testBoundary, allow: closed }]]) {
    assert.equal(platformSurfaceBoundaryErrors(fixed, actual, [boundary, ...tests], [client.id]).errors.length, 1);
  }
});

test("test-to-test fixture dependency is curated per directed edge", () => {
  const fixtures = { ...entry, features: ["trial", "contracts"], platformLayout: { ...layout,
    testDependencies: [{ from: "trial", to: "contracts" }] } };
  assert.deepEqual(platformTestEdges(fixtures, "trial"), ["package.extension.host.feature.contracts.test"]);
  assert.deepEqual(platformTestEdges(fixtures, "contracts"), []);
});

test("trusted trial byte evaluation is structural, singular and exact to its existing owner", () => {
  const host = { id: "extension.host", path: "packages/host", package_name: "@extension-foundation/host",
    role: "foundation-component", owner_document: "ADR-0024" };
  const path = "src/trial/load-bytes.ts";
  const source = 'import(`data:text/javascript;base64,${Buffer.from(bytes).toString("base64")}#${identity}`)';
  const imports = (text: string) => analyzeSource(path, text).dynamicModuleImports;
  assert.equal(permitsTrialByteEvaluation(host, path, imports(source)), true);
  for (const altered of [{ ...host, id: "extension.core" }, { ...host, path: "packages/other" },
    { ...host, owner_document: "ADR-0001" }, { ...host, package_name: "@extension-foundation/other" },
    { ...host, role: "integration-adapter" }]) assert.equal(permitsTrialByteEvaluation(altered, path, imports(source)), false);
  assert.equal(permitsTrialByteEvaluation(host, "src/trial/files.ts", imports(source)), false);
  for (const rejected of ['import(url)', 'import("node:fs")', source + ";" + source,
    source.replace("data:text/javascript;base64,", "file:"), source.replace('"base64"', '"hex"'),
    source.replace("Buffer.from", "Other.from"), source.replace("identity", "callerUrl"),
    source.replace("Buffer.from(bytes)", 'Buffer.from(bytes, "utf8")')]) {
    assert.equal(permitsTrialByteEvaluation(host, path, imports(rejected)), false, rejected);
  }
});

test("only the verified byte loader role can hold its exact minimal native capability", () => {
  const row = { id: "trial.byte-loader", role: "verified-byte-loader" as const, files: ["src/trial/load-bytes.ts"],
    entrypoints: ["src/trial/load-bytes.ts"], tests: [] };
  const trial = { ...entry, platformLayout: { ...layout, surfaces: [row] } };
  const boundary = { id: "package.extension.host.trial.byte-loader", dependencyMode: "runtime",
    roots: ["packages/host/src/trial/load-bytes.ts"], entrypoints: ["packages/host/src/trial/load-bytes.ts"],
    allow: { boundaries: [], packages: [], builtins: ["node:buffer"], runtimeReferences: ["dynamic"] } };
  assert.deepEqual(platformSurfaceBoundaryErrors(trial, boundary.roots, [boundary], []).errors, []);
  for (const changed of [{ ...boundary, roots: ["packages/host/src/trial"] },
    { ...boundary, allow: { ...boundary.allow, builtins: ["node:buffer", "node:fs"] } },
    { ...boundary, allow: { ...boundary.allow, packages: ["extra"] } },
    { ...boundary, allow: { ...boundary.allow, boundaries: [client.id] } }]) {
    assert.equal(platformSurfaceBoundaryErrors(trial, boundary.roots, [changed], [client.id]).errors.length, 1);
  }
  assert.equal(platformSurfaceBoundaryErrors({ ...trial, id: "other" }, boundary.roots, [boundary], []).errors.length, 1);
});
