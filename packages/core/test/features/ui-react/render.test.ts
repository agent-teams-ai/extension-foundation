import assert from "node:assert/strict"
import test from "node:test"
import { createElement, type ElementType } from "react"
import { renderToStaticMarkup } from "react-dom/server"

// Node does not load .tsx, so the test runs the built files and takes their types from the source.
const ui: typeof import("../../../src/features/ui-react/index.tsx") = await import(new URL("../../../dist/ui-react.js", import.meta.url).href)
const contract: typeof import("../../../src/features/contract/index.ts") = await import(new URL("../../../dist/index.js", import.meta.url).href)

const tree = createElement(ui.Stack, null,
  createElement(ui.Row, null, createElement(ui.Text, null, "a")),
  createElement(ui.List, { label: "l" }))

test("a resolve that returns element names renders the kinds in order", () => {
  const resolve = (kind: string): ElementType => kind as ElementType
  const markup = renderToStaticMarkup(createElement(ui.ComponentsProvider, { resolve }, tree))
  assert.equal(markup, '<stack><row><text>a</text></row><list label="l"></list></stack>')
})

test("Place resolves under the reserved kind with point and input", () => {
  const point = contract.definePoint("acme/test/panel", { kind: contract.tab, input: undefined as never })
  const seen: unknown[] = []
  const Draw = (props: object) => { seen.push(props); return null }
  renderToStaticMarkup(createElement(ui.ComponentsProvider, { resolve: (kind) => (kind === "place" ? Draw : undefined) },
    createElement(ui.Place<never>, { point, input: 1 as never })))
  assert.deepEqual(seen, [{ point, input: 1 }])
})

test("without a provider or an implementation the error names the kind", () => {
  assert.throws(() => renderToStaticMarkup(createElement(ui.Stack)), /"stack"/u)
  assert.throws(() => renderToStaticMarkup(createElement(ui.ComponentsProvider, { resolve: () => undefined },
    createElement(ui.Status, { label: "x" }))), /"status"/u)
})
