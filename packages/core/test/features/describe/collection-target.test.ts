import assert from "node:assert/strict"
import test from "node:test"
import { defineCollect, definePlugin } from "../../../src/features/contract/index.ts"
import { collectionContract } from "../../../src/features/describe/index.ts"
import { Type } from "typebox"
import { inputFor, manifestOf, sha256 } from "./support.ts"

const point = defineCollect("test/document/review", { input: Type.Object({ title: Type.String() }), output: Type.Object({ text: Type.String() }) })
const changed = defineCollect("test/document/review", { input: Type.Object({ title: Type.String() }), output: Type.Number() })
const plugin = definePlugin({ id: "test/reviewer", contributes: [point.collect("author", { run: async () => ({ run: async () => null }) })] })

test("collect target's actual descriptor contributes its contract to the manifest", () => {
  const manifest = manifestOf(inputFor(plugin, []))
  assert.deepEqual(manifest.needs, [{ id: point.op, contract: collectionContract(point, sha256) }])
  assert.notEqual(collectionContract(point, sha256), collectionContract(changed, sha256))
})
