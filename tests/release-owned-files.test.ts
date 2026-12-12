import assert from "node:assert/strict";
import test from "node:test";
import { releaseOwnedErrors } from "../architecture/checks/release-owned-files.ts";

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
