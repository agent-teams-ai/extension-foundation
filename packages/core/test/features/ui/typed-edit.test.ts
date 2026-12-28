import assert from "node:assert/strict"
import test from "node:test"
import { createTypedEdit } from "../../../src/features/ui/index.ts"

test("a mount orders edits and reset intents and rejects foreign and stale tokens", () => {
  const field = createTypedEdit("")
  const other = createTypedEdit("")
  const a = field.change("A")
  const ab = field.change("AB")
  const again = field.change("A")
  assert.equal(field.render("wrong", { kind: "ack", receipt: other.change("other") }), "A")
  assert.equal(field.render("old", { kind: "ack", receipt: ab }), "A")
  assert.equal(field.render("refresh"), "A")
  assert.equal(field.render("corrected", { kind: "ack", receipt: again }), "corrected")
  assert.equal(field.render("duplicate", { kind: "ack", receipt: again }), "corrected")
  const oldReset = field.reset()
  const newer = field.change("newer")
  assert.equal(field.render("old reset", { kind: "reset", reset: oldReset }), "newer")
  const reset = field.reset()
  assert.equal(field.render("reset", { kind: "reset", reset }), "reset")
  assert.equal(field.render("obsolete", { kind: "ack", receipt: newer }), "reset")
  assert.equal(field.render("duplicate reset", { kind: "reset", reset }), "reset")
  assert.equal(field.render("stale", { kind: "ack", receipt: a }), "reset")
  field.close()
  assert.throws(() => field.reset())
  other.close()
})
