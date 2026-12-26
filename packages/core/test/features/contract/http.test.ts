import assert from "node:assert/strict"
import { createHash } from "node:crypto"
import test from "node:test"
import { http } from "../../../src/features/contract/index.ts"
import { describeCapability } from "../../../src/features/describe/index.ts"

const sha256 = (text: string): string => createHash("sha256").update(text).digest("hex")

test("http.request is a sending capability that cannot be used without a limit", () => {
  const described = describeCapability(http.request, sha256)
  assert.equal(described.id, "host/http.request")
  assert.equal(described.effect, "send")
  assert.equal(described.object, undefined)
  assert.equal(described.only?.required, true)
  assert.deepEqual(described.only?.schema["required"], ["to"])
  assert.equal(described.only?.schema["additionalProperties"], false)
})
