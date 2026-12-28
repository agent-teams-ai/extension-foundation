import assert from "node:assert/strict"
import test from "node:test"
import { JSDOM } from "jsdom"
import { createTypedEdit, type EditReceipt } from "@extension-foundation/core/ui"
import { typedText } from "../../../src/client/typed-text.ts"

test("one authority rejects late edits and resets once after composition", () => {
  const dom = new JSDOM("<!doctype html><input>")
  const element = dom.window.document.querySelector("input")!
  const edit = createTypedEdit("")
  const changes: { value: string; receipt: EditReceipt }[] = []
  const field = typedText({ element, edit, change: (value, receipt) => { changes.push({ value, receipt }) } })
  const event = (name: string) => element.dispatchEvent(new dom.window.Event(name))
  const type = (value: string) => { element.value = value; event("input") }
  type("A"); type("AB"); type("A")
  field.render("old correction", { kind: "ack", receipt: changes[1]!.receipt })
  assert.equal(element.value, "A")
  event("compositionstart")
  element.value = "composing"; event("input")
  const reset = edit.reset()
  field.render("reset", { kind: "reset", reset })
  field.render("stale", { kind: "ack", receipt: changes[2]!.receipt })
  assert.equal(element.value, "composing")
  event("compositionend")
  assert.equal(element.value, "reset")
  event("input")
  assert.equal(changes.length, 3)
  type("next")
  element.setSelectionRange(2, 3)
  event("compositionstart")
  element.value = "nextX"; event("input")
  field.render("correction", { kind: "ack", receipt: changes[3]!.receipt })
  assert.equal(element.value, "nextX")
  event("compositionend"); event("input")
  assert.equal(changes.length, 5)
  assert.equal(changes[4]!.value, "nextX")
  element.setSelectionRange(2, 4)
  field.render("cut", { kind: "ack", receipt: changes[4]!.receipt })
  assert.equal(element.value, "cut")
  assert.equal(element.selectionStart, 2)
  assert.equal(element.selectionEnd, 3)
  field.close(); field.close()
  type("after close")
  assert.equal(changes.length, 5)
  assert.throws(() => field.render("x"), /closed/)
  edit.close(); dom.window.close()
})

test("composition keeps a same-text edit distinct and applies an ack when there was no edit", () => {
  const dom = new JSDOM("<!doctype html><textarea></textarea>")
  const element = dom.window.document.querySelector("textarea")!
  const edit = createTypedEdit("")
  const receipts: EditReceipt[] = []
  const field = typedText({ element, edit, change: (_value, receipt) => { receipts.push(receipt) } })
  const event = (name: string) => element.dispatchEvent(new dom.window.Event(name))
  element.value = "A"; event("input")
  event("compositionstart")
  field.render("corrected", { kind: "ack", receipt: receipts[0]! })
  assert.equal(element.value, "A")
  event("compositionend")
  assert.equal(element.value, "corrected")
  element.value = "A"; event("input")
  event("compositionstart"); element.value = "AB"; event("input")
  element.value = "A"; event("input")
  event("compositionend"); event("input")
  assert.equal(receipts.length, 3)
  field.render("stale", { kind: "ack", receipt: receipts[1]! })
  assert.equal(element.value, "A")
  field.close(); edit.close(); dom.window.close()
})
