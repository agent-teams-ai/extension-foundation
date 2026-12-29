import assert from "node:assert/strict"
import test from "node:test"
import { JSDOM } from "jsdom"
import { createStyleOwner, splitStyles } from "../../../src/dom/styles.ts"

test("one page-owned style stays until its last user and then leaves", () => {
  const document = new JSDOM("<!doctype html><head></head><body></body>").window.document
  const owner = createStyleOwner()
  const first = owner.use(document, "digest:view:shared", "p { color: red }")
  const second = owner.use(document, "digest:view:shared", "p { color: red }")
  assert.equal(document.head.querySelectorAll("style").length, 1)
  assert.throws(() => owner.use(document, "digest:view:shared", "p { color: blue }"), /stylesheet-identity-mismatch/u)
  first()
  assert.equal(document.head.querySelectorAll("style").length, 1)
  second()
  assert.equal(document.head.querySelectorAll("style").length, 0)
})

test("a failed final detach keeps its reference for an explicit retry", () => {
  const document = new JSDOM("<!doctype html><head></head><body></body>").window.document
  const owner = createStyleOwner()
  const stop = owner.use(document, "digest:view:shared", "p {}")
  const style = document.head.querySelector("style")
  assert.ok(style)
  const remove = style.remove.bind(style)
  style.remove = () => { throw new Error("detachment failed") }
  assert.throws(stop, /detachment failed/u)
  assert.equal(document.head.querySelectorAll("style").length, 1)
  style.remove = remove
  stop()
  assert.equal(document.head.querySelectorAll("style").length, 0)
})

test("Kit document rules and view rules are separated without inventing markers", () => {
  assert.deepEqual(splitStyles("/* document */@font-face {}\n/* view */p {}"), { document: "@font-face {}\n", view: "p {}" })
  assert.deepEqual(splitStyles("p {}"), { document: "", view: "p {}" })
  assert.throws(() => splitStyles("/* document */@font-face {}"), /invalid-style-file/u)
})
