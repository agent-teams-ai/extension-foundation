import assert from "node:assert/strict"
import test from "node:test"
import { createTypedEdit } from "../../../src/features/ui/index.ts"

test("a mount orders edits and reset intents and rejects foreign and stale tokens", () => {
  const field = createTypedEdit("")
  const other = createTypedEdit("")
  const a = field.change("A")
  const ab = field.change("AB")
  const again = field.change("A")
  assert.equal(field.render("wrong", { kind: "ack", receipt: other.change("other") }).value, "A")
  assert.equal(field.render("old", { kind: "ack", receipt: ab }).value, "A")
  assert.equal(field.render("refresh").value, "A")
  assert.equal(field.render("corrected", { kind: "ack", receipt: again }).value, "corrected")
  assert.equal(field.render("duplicate", { kind: "ack", receipt: again }).value, "corrected")
  const oldReset = field.reset()
  const newer = field.change("newer")
  assert.equal(field.render("old reset", { kind: "reset", reset: oldReset }).value, "newer")
  const reset = field.reset()
  assert.equal(field.render("reset", { kind: "reset", reset }).value, "reset")
  assert.equal(field.render("obsolete", { kind: "ack", receipt: newer }).value, "reset")
  assert.equal(field.render("duplicate reset", { kind: "reset", reset }).value, "reset")
  assert.equal(field.render("stale", { kind: "ack", receipt: a }).value, "reset")
  field.close()
  assert.throws(() => field.reset())
  other.close()
})


test("render classifies only accepted acknowledgement and reset", () => {
  const edit = createTypedEdit("start")
  const stale = edit.change("A")
  const current = edit.change("AB")
  assert.deepEqual(edit.render("late", { kind: "ack", receipt: stale }), { value: "AB", transition: "unchanged" })
  assert.deepEqual(edit.render("corrected", { kind: "ack", receipt: current }), { value: "corrected", transition: "ack" })
  const reset = edit.reset()
  assert.deepEqual(edit.render("corrected", { kind: "reset", reset }), { value: "corrected", transition: "reset" })
  assert.deepEqual(edit.render("again", { kind: "reset", reset }), { value: "corrected", transition: "unchanged" })
  edit.close()
})
