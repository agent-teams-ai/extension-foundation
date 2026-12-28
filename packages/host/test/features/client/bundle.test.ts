import assert from "node:assert/strict"
import test from "node:test"
import { gzipSync } from "node:zlib"
import { build } from "esbuild"

test("the actual browser client bundles without framework, schema or Node runtime dependencies", async t => {
  const bundle = await build({ entryPoints: [new URL("../../../src/client/index.ts", import.meta.url).pathname], bundle: true,
    write: false, minify: true, platform: "browser", format: "esm", metafile: true, target: "es2024" })
  const inputs = Object.keys(bundle.metafile.inputs)
  assert.equal(inputs.some(input => /(?:^|\/)(?:effect|typebox|react)(?:\/|$)/.test(input)), false)
  const outputs = Object.values(bundle.metafile.outputs)
  assert.equal(bundle.outputFiles.length, 1, "measure the complete client, not one chunk")
  assert.equal(outputs.length, 1)
  for (const output of outputs) {
    assert.equal(output.imports.some(entry => entry.path.startsWith("node:")), false)
    assert.equal(output.imports.some(entry => entry.external), false, "all client dependencies must be bundled")
  }
  assert.deepEqual(outputs[0]!.exports.toSorted(), ["answersOf", "browserTheme", "browserTimer", "createPluginClient", "formOf", "formValue", "inputOf"].toSorted())
  const bytes = gzipSync(bundle.outputFiles[0]!.contents).byteLength
  const targetBytes = 14 * 1024, maximumBytes = 16 * 1024
  t.diagnostic(`client gzip bytes: ${bytes}; target: ${targetBytes}; maximum: ${maximumBytes}`)
  assert.ok(bytes <= maximumBytes, `client gzip ${bytes} exceeds ${maximumBytes} bytes`)
})
