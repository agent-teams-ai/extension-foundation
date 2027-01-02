import assert from "node:assert/strict"
import test from "node:test"
import { JSDOM } from "jsdom"
import type { ViewContext } from "@extension-foundation/core/run"
import { attachSpot } from "../../../src/dom/index.ts"
import { createStyleOwner } from "../../../src/dom/styles.ts"
import type { PluginClient, ViewItem } from "../../../src/client/contracts.ts"
import { fixture, item } from "../react/support.ts"

const spotId = "acme/reports/title"
const spotItem = (plugin: string, name: string, at: string, way?: string): ViewItem => ({
  ...item(name, `${plugin}/${name}`), id: `${plugin}/${name}`, contribution: `${plugin}/${name}`,
  plugin, pluginTitle: plugin, fields: { at }, digest: `sha256:${"a".repeat(64)}`,
  views: [{ web: "view.js", styles: "shared" as const, html: false }],
  ...(way === undefined ? {} : { input: { way } }),
})
async function settle(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 5))
}

const viewClient = (f: ReturnType<typeof fixture>): PluginClient => ({ ...f.client, viewFile: async () => new Uint8Array([1]) })

test("attachSpot places neighbors and wraps the same element, and close puts everything back", async () => {
  const f = fixture()
  const dom = new JSDOM("<!doctype html><body><main><h2 id=\"title\">Title</h2></main></body>")
  const document = dom.window.document
  const title = document.getElementById("title") as HTMLElement
  const pageSetup = {
    styles: createStyleOwner(), reportError: () => {}, theme: {
      read: () => ({ dark: false, direction: "ltr" as const, language: "en", reducedMotion: false }), watch: () => () => {},
    },
    fixture: { allows: () => true, reserve: () => ({ release: () => {}, retainUntilRealmRetired: () => {} }),
      load: async () => ((element: HTMLElement, ctx: ViewContext) => {
        const way = (ctx.input as { way?: string }).way
        if (way === "around") {
          const box = element.ownerDocument.createElement("div")
          box.setAttribute("data-around", "")
          box.append(ctx.ui.content as HTMLElement)
          element.append(box)
          return
        }
        element.textContent = way ?? ""
      }) },
  }
  f.place(spotId).write([spotItem("acme/a", "before", "before", "before"), spotItem("acme/b", "after", "after", "after"),
    spotItem("acme/c", "around", "around", "around")])
  const mounted = attachSpot({ client: viewClient(f), page: pageSetup as never,
    element: title, point: { id: spotId }, input: { before: "before", after: "after", around: "around" } })
  await settle()
  try {
    const main = document.querySelector("main") as HTMLElement
    const before = main.querySelector("[data-plugin-spot-item]")
    assert.ok(before)
    assert.ok(title.getAttribute("data-plugin-border") !== null, "the wrapped element stops shared view styles")
    const around = document.querySelector("[data-around]")
    assert.ok(around)
    assert.ok(around.contains(title), "the application element is moved into the view, not copied")
    assert.equal(document.querySelectorAll("#title").length, 1, "never copied")
    const spot = main.querySelector("[data-plugin-spot]") as HTMLElement
    const beforeHost = main.querySelector('[data-plugin-spot-item="acme/a/before"]') as Node
    const afterHost = main.querySelector('[data-plugin-spot-item="acme/b/after"]') as Node
    assert.ok(beforeHost.compareDocumentPosition(spot) & document.defaultView!.Node.DOCUMENT_POSITION_FOLLOWING)
    assert.ok(spot.compareDocumentPosition(afterHost) & document.defaultView!.Node.DOCUMENT_POSITION_FOLLOWING)
  } finally {
    mounted.close()
    assert.equal(document.querySelector("[data-plugin-spot]"), null)
    assert.equal(document.getElementById("title"), title, "the application element is back in its place")
    assert.equal(title.getAttribute("data-plugin-border"), null)
    assert.equal(document.querySelector("[data-plugin-spot-item]"), null)
  }
})

test("attachSpot returns the default when an around view forgets its content", async () => {
  const f = fixture()
  const dom = new JSDOM("<!doctype html><body><main><h2 id=\"title\">Title</h2></main></body>")
  const document = dom.window.document
  const title = document.getElementById("title") as HTMLElement
  f.place(spotId).write([spotItem("acme/a", "around", "around")])
  const pageSetup = {
    styles: createStyleOwner(), reportError: () => {}, theme: {
      read: () => ({ dark: false, direction: "ltr" as const, language: "en", reducedMotion: false }), watch: () => () => {},
    },
    fixture: { allows: () => true, reserve: () => ({ release: () => {}, retainUntilRealmRetired: () => {} }),
      load: async () => ((element: HTMLElement) => { element.textContent = "no content" }) },
  }
  const failures: string[] = []
  const mounted = attachSpot({ client: viewClient(f), page: pageSetup as never,
    element: title, point: { id: spotId }, input: {}, failed: (reason) => { failures.push(reason) } })
  await settle()
  try {
    assert.deepEqual(failures, ["error"])
    assert.equal(document.querySelector("[data-plugin-spot-around]"), null)
    assert.equal(document.getElementById("title"), title)
    assert.ok(title.isConnected)
  } finally { mounted.close() }
})

test("attachSpot keeps the default until the replacement has drawn and returns it after a failure", async () => {
  const f = fixture()
  const dom = new JSDOM("<!doctype html><body><main><h2 id=\"title\">Title</h2></main></body>")
  const document = dom.window.document
  const title = document.getElementById("title") as HTMLElement
  f.place(spotId).write([spotItem("acme/a", "instead", "instead")])
  let drawFails = false
  const pageSetup = {
    styles: createStyleOwner(), reportError: () => {}, theme: {
      read: () => ({ dark: false, direction: "ltr" as const, language: "en", reducedMotion: false }), watch: () => () => {},
    },
    fixture: { allows: () => true, reserve: () => ({ release: () => {}, retainUntilRealmRetired: () => {} }),
      load: async () => ((element: HTMLElement) => {
        if (drawFails) {throw new Error("draw failed")}
        element.textContent = "replaced"
      }) },
  }
  const mounted = attachSpot({ client: viewClient(f), page: pageSetup as never, element: title, point: { id: spotId }, input: {} })
  await settle()
  try {
    const main = document.querySelector("main") as HTMLElement
    assert.equal(main.textContent?.trim(), "replaced")
    assert.equal(title.isConnected, false, "the replaced default element is kept outside the document")
    drawFails = true
    f.place(spotId).write([spotItem("acme/a", "instead", "instead"), spotItem("acme/b", "after", "after")])
    await settle()
    assert.ok(title.isConnected, "after a failure the default returns")
  } finally { mounted.close() }
})
