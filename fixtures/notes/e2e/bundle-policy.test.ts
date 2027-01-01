import assert from "node:assert/strict";
import test from "node:test";
import type { Metafile } from "esbuild";
import { verifyBrowserBundle } from "../desktop/bundle-policy.ts";

const bundle = (path?: string): Metafile => ({ inputs: { "renderer.ts": { bytes: 1, imports: [] } }, outputs: {
  "renderer.js": { bytes: 1, inputs: { "renderer.ts": { bytesInOutput: 1 } }, exports: [], imports: path === undefined ? [] : [{ path, kind: "import-statement", external: true }] },
} });
test("the browser gate refuses missing inventory and forbidden external imports absent from inputs", () => {
  assert.throws(() => verifyBrowserBundle(undefined), /inventory-required/u);
  assert.throws(() => verifyBrowserBundle({ inputs: {}, outputs: {} }), /inventory-required/u);
  for (const path of ["node:fs", "effect", "effect/Scope", "typebox/value", "node_modules\\effect\\index.js"]) {
    assert.throws(() => verifyBrowserBundle(bundle(path)), /server-code/u);
  }
  verifyBrowserBundle(bundle("react"));
  verifyBrowserBundle(bundle("typebox/value"), true);
  assert.throws(() => verifyBrowserBundle(bundle("effect/Scope"), true), /server-code/u);
});
