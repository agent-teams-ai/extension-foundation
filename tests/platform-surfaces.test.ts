import assert from "node:assert/strict";
import test from "node:test";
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
    { ...layout, extra: true }, { ...layout, surfaces: [{ ...row, role: "anything" }] },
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
    entrypoints: ["src/client/composition/client.factory.ts"], tests: [{ id: "feature.client.test", root: "test/features/client" }] };
  const fixed = { ...entry, platformLayout: { ...layout, surfaces: [row] } };
  const boundary = { ...client, roots: ["packages/host/src/client/composition/client.factory.ts"],
    entrypoints: ["packages/host/src/client/composition/client.factory.ts"] };
  const testBoundary = { id: "package.extension.host.feature.client.test", dependencyMode: "development",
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
