/// <reference types="node" />
import assert from "node:assert/strict"
import test from "node:test"
import { Type } from "typebox"
import { defineOperation, definePoint, menuAction, page, panel, settingsSection, widget } from "../../../src/features/contract/index.ts"

test("a menu action describes one operation and its input without loading a view", () => {
  const menu = definePoint("a/b/menu", { kind: menuAction, input: Type.Object({ item: Type.String() }) })
  const run = defineOperation("a/b/open", { input: Type.Object({ id: Type.String(), title: Type.String() }), output: Type.Null() })
  const action = menu.add("open", { title: "Open", icon: "open", run, input: { id: "item" } })
  assert.deepEqual(action.fields, { title: "Open", icon: "open", run: "a/b/open" })
  assert.deepEqual(action.uses.map((use) => use.use), [{ id: "a/b/open" }])
  assert.deepEqual(action.input, { id: "item" })
  assert.equal(action.views, undefined)
  assert.deepEqual(menu.link({ item: "1" }), { target: "a/b/menu", input: { item: "1" } })
  assert.throws(() => Reflect.apply(menu.add, undefined, ["bad", { title: "Bad", run, view: async () => null }]), TypeError)
})

test("initial places have explicit names and page paths are bounded", () => {
  assert.deepEqual([page.name, settingsSection.name, widget.name, panel.name], ["page", "settings-section", "widget", "panel"])
  const pages = definePoint("a/b/pages", { kind: page, input: Type.Object({}) })
  const view = async () => ({ default: () => null })
  assert.doesNotThrow(() => pages.add("home", { title: "Home", path: "home", view }))
  for (const path of ["", "/home", "Home", "x".repeat(65)]) {
    assert.throws(() => pages.add("bad", { title: "Bad", path, view }), TypeError)
  }
})
