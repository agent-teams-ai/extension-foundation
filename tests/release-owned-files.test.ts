import assert from "node:assert/strict";
import test from "node:test";
import { releaseOwnedErrors } from "../architecture/checks/release-owned-files.ts";
import { releaseDecision, type PackageRegistryState } from "../architecture/tooling/npm-release/release-decision.ts";

test("released API baselines and changelogs change only with their package version", () => {
  const released = new Set(["core"]);
  const errors = (status: string, path: string) => releaseOwnedErrors([{ status, path }], name => released.has(name));
  assert.deepEqual(errors("M", "architecture/public-api/core.json"), []);
  assert.deepEqual(errors("A", "packages/core/CHANGELOG.md"), []);
  assert.deepEqual(errors("M", "packages/catalog/src/features/catalog-resolution/index.ts"), []);
  assert.deepEqual(errors("M", "architecture/public-api/catalog.json"),
    ["architecture/public-api/catalog.json: changes only in a release with a new packages/catalog/package.json version"]);
  assert.deepEqual(errors("M", "packages/node-catalog/CHANGELOG.md"),
    ["packages/node-catalog/CHANGELOG.md: changes only in a release with a new packages/node-catalog/package.json version"]);
  assert.deepEqual(errors("D", "architecture/public-api/core.json"),
    ["architecture/public-api/core.json: a release-owned file cannot be deleted"]);
});

const state = (overrides: Partial<PackageRegistryState> = {}): PackageRegistryState => ({ name: "@extension-foundation/core",
  version: "0.2.0", integrity: "sha512-new", packageExists: true, publishedIntegrity: undefined, latest: "0.1.0", ...overrides });

test("a release run publishes only admitted bytes that npm does not hold under the same version", () => {
  const decide = (...states: PackageRegistryState[]) => {
    const { ready, registered, bootstrap, unreleased } = releaseDecision(states);
    return { ready, registered, bootstrap, unreleased };
  };
  assert.deepEqual(decide(state()), { ready: true, registered: true, bootstrap: [], unreleased: [] });
  assert.deepEqual(decide(state({ publishedIntegrity: "sha512-new" })), { ready: true, registered: true, bootstrap: [], unreleased: [] });
  assert.deepEqual(decide(state({ publishedIntegrity: "sha512-new", latest: "0.2.0" })),
    { ready: false, registered: true, bootstrap: [], unreleased: [] });
  assert.deepEqual(decide(state(), state({ name: "@extension-foundation/catalog", packageExists: false, latest: undefined })),
    { ready: false, registered: false, bootstrap: ["@extension-foundation/catalog"], unreleased: [] });
  assert.deepEqual(decide(state(), state({ name: "@extension-foundation/catalog", version: "0.1.0", publishedIntegrity: "sha512-old" })),
    { ready: false, registered: false, bootstrap: [], unreleased: ["@extension-foundation/catalog@0.1.0"] });
});
