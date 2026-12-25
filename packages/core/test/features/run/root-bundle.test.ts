/// <reference types="node" />
import assert from "node:assert/strict"
import test from "node:test"
import { fileURLToPath } from "node:url"
import { build } from "esbuild"

const inputsOf = async (entry: string): Promise<readonly string[]> => {
  const result = await build({
    entryPoints: [fileURLToPath(new URL(`../../../src/${entry}`, import.meta.url))],
    bundle: true, write: false, metafile: true, format: "esm", platform: "neutral", mainFields: ["module", "main"], logLevel: "silent",
  })
  return Object.keys(result.metafile.inputs)
}

test("3. the root of core bundles nothing of run, run bundles neither typebox nor Node", async () => {
  assert.ok((await inputsOf("index.ts")).every((input) => !input.includes("features/run/")))
  const run = await inputsOf("run.ts")
  assert.ok(run.some((input) => input.includes("features/run/")))
  assert.ok(run.every((input) => !input.includes("typebox") && !input.startsWith("node:")))
})
