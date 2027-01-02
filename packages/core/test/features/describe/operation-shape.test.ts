import assert from "node:assert/strict"
import test from "node:test"
import { Type } from "typebox"
import { defineOperation } from "../../../src/features/contract/index.ts"
import { operationShape } from "../../../src/features/describe/index.ts"

test("operationShape normalizes its schema and rejects undescribed inputs", () => {
  const first = defineOperation("a/b/read", { input: Type.Object({ b: Type.String({ title: "Label" }), a: Type.Number() }), output: Type.String() })
  const second = defineOperation("a/b/read", { input: Type.Object({ a: Type.Number(), b: Type.String() }), output: Type.String() })
  assert.deepEqual(operationShape(first), operationShape(second))
  // @ts-expect-error a bare descriptor-like object is not an operation
  assert.throws(() => operationShape({ kind: "operation", op: "a/b/read", input: {}, output: {} }), TypeError)
  const bound = defineOperation("a/b/bound", { input: Type.Object({ id: Type.String() }), output: Type.Null(), object: "id" }).on({ id: "id" })
  // @ts-expect-error a bound need is not a complete operation
  if (false) operationShape(bound)
})
