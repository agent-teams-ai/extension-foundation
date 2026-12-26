import assert from "node:assert/strict"
import test from "node:test"
import { Type } from "typebox"
import { Value } from "typebox/value"
import { components, defineComponent, type Node } from "../../../src/features/ui/index.ts"

const base = ["stack", "row", "text", "action", "field", "list"]
const composite = ["section", "card", "form", "tabs", "table", "image", "status"] as const

test("there are 13 kinds and only composite kinds unfold", () => {
  assert.deepEqual(Object.keys(components), [...base, ...composite])
  for (const kind of base) assert.equal(components[kind as "stack"].unfold, undefined, kind)
  for (const kind of composite) assert.equal(typeof components[kind].unfold, "function", kind)
})

test("schemas are closed and take data only", () => {
  assert.equal(Value.Check(components.text.props, { color: "accent", lines: 1 }), true)
  assert.equal(Value.Check(components.text.props, { color: { light: "#fff", dark: "#000" } }), true)
  assert.equal(Value.Check(components.text.props, { color: "red" }), false)
  assert.equal(Value.Check(components.text.props, { lines: 0 }), false)
  assert.equal(Value.Check(components.status.props, { label: "a", progress: 2 }), false)
  for (const kind of [...base, ...composite]) {
    assert.equal(Value.Check(components[kind as "stack"].props, { className: "x" }), false, kind)
  }
})

test("a special component keeps its name and schema", () => {
  const props = Type.Object({ title: Type.String() })
  const board = defineComponent("acme/board", props)
  assert.equal(board.kind, "acme/board")
  assert.equal(board.props, props)
})

const content: Node[] = [{ kind: "text", props: { children: "inner" } }]
const noop = () => {}
const samples: Record<(typeof composite)[number], object[]> = {
  section: [{ title: "T" }, { title: "T", hint: "H", children: content }],
  card: [{ title: "T", children: content }, { title: "T", onPress: noop }],
  form: [{ submitLabel: "S", onSubmit: noop, children: content }, { submitLabel: "S", onSubmit: noop, busy: true, error: "E" }],
  tabs: [{ items: [{ id: "a", label: "A" }, { id: "b", label: "B" }], value: "a", onChange: noop, children: content }],
  table: [
    { label: "L", columns: [{ id: "c", label: "C" }], rows: [{ id: "r", cells: { c: 1 } }], onRowPress: noop, onMore: noop },
    { label: "L", columns: [{ id: "c", label: "C" }], rows: [{ id: "r", cells: {} }], onRowPress: noop, empty: "none" },
  ],
  image: [{ source: "a.png", label: "Picture" }],
  status: [{ label: "Done" }, { label: "Failed", tone: "danger", progress: 0.25 }],
}

function walk(node: Node, visit: (node: Node) => void): void {
  visit(node)
  for (const child of node.children ?? []) walk(child, visit)
}
const unfolded = (kind: (typeof composite)[number], props: object): Node[] => {
  const seen: Node[] = []
  walk(components[kind].unfold!(props), (node) => seen.push(node))
  return seen
}

for (const kind of composite) {
  test(`${kind} unfolds into base kinds with no empty label`, () => {
    for (const props of samples[kind]) {
      for (const node of unfolded(kind, props)) {
        assert.ok(base.includes(node.kind), node.kind)
        const { label } = node.props as { label?: unknown }
        if (node.kind === "action" || node.kind === "list" || node.kind === "field") {
          assert.equal(typeof label, "string")
          assert.notEqual(label, "")
        }
        if (node.kind === "text") assert.notEqual((node.props as { children?: unknown }).children ?? "", "")
        assert.equal(Value.Check(components[node.kind as "stack"].props, data(node.props)), true, JSON.stringify(node.props))
      }
    }
  })
}
function data(props: object): object {
  return Object.fromEntries(Object.entries(props).filter(([name, value]) => name !== "children" && typeof value !== "function"))
}

test("unfolding keeps the content and the calls", () => {
  const texts = (kind: (typeof composite)[number], props: object) =>
    unfolded(kind, props).map((node) => (node.props as { children?: unknown }).children).filter((value) => typeof value === "string")
  assert.deepEqual(texts("section", samples.section[1]!), ["T", "H", "inner"])
  assert.deepEqual(texts("image", samples.image[0]!), ["Picture"])
  const calls: string[] = []
  const press = (kind: (typeof composite)[number], props: object) => {
    for (const node of unfolded(kind, props)) (node.props as { onPress?: () => void }).onPress?.()
  }
  press("form", { submitLabel: "S", onSubmit: () => calls.push("submit") })
  press("card", { title: "T", onPress: () => calls.push("card") })
  press("tabs", { items: [{ id: "a", label: "A" }], value: "a", onChange: (id: string) => calls.push(`tab ${id}`) })
  press("table", { label: "L", columns: [{ id: "c", label: "C" }], rows: [{ id: "r", cells: { c: 1 } }],
    onRowPress: (id: string) => calls.push(`row ${id}`), onMore: () => calls.push("more") })
  assert.deepEqual(calls, ["submit", "card", "tab a", "row r"])
})
