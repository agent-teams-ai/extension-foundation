import assert from "node:assert/strict"
import { writeFile } from "node:fs/promises"
import { join } from "node:path"
import test from "node:test"
import { build } from "esbuild"
import { author, text } from "./author.ts"
import { openPage, origin } from "./browser.ts"
import { flatHost, shadowHost } from "./hosts.ts"
import { component } from "./sources.ts"

/** Loads `web.js` and a Host into the page and mounts the view. */
const start = (web: string, host: string): string => `(async () => {
  const [view, port] = await Promise.all([import("${origin}/${web}"), import("${origin}/${host}")])
  window.port = port
  window.element = port.place()
  window.unmount = view.mount(window.element, { name: "Ada" }, port.host)
})()`

test("web.js draws in an empty page and leaves nothing after unmount", async (context) => {
  const plugin = await author(component)
  context.after(plugin.remove)
  const { files } = await plugin.build("view.tsx")
  const page = await openPage(context, new Map([["web.js", text(files, ".web.js")], ["host.js", flatHost]]))
  if (page === undefined) return
  await page.evaluate(start("web.js", "host.js"))
  assert.equal(await page.locator("x-stack > #title").textContent(), "Ada")
  assert.equal(await page.locator("x-stack x-text").count(), 1)
  await page.click("#more")
  assert.equal(await page.locator("#more").textContent(), "1")
  assert.equal(await page.evaluate("window.unmount(), window.element.childNodes.length"), 0)
  assert.deepEqual(await page.evaluate("window.port.failures"), [])
})

test("components of a shadow root stand outside it and keep the author's content", async (context) => {
  const plugin = await author({
    "view.tsx": `import { Field, Section, Stack } from "@extension-foundation/core/ui/react"
      import { useState } from "react"
      export default function View() {
        const [value, setValue] = useState("")
        return <Stack><Section title="s"><p id="own">{value}</p></Section><Field label="f" value={value} onChange={setValue} {...({ editTransition: "reset" } as object)} /></Stack>
      }`,
  })
  context.after(plugin.remove)
  const { files } = await plugin.build("view.tsx")
  const page = await openPage(context, new Map([["web.js", text(files, ".web.js")], ["host.js", shadowHost]]))
  if (page === undefined) return
  await page.evaluate(start("web.js", "host.js"))
  assert.equal(await page.evaluate("window.port.drawn.find(entry => entry.kind === 'field').presentation.marked"), false)
  assert.deepEqual(await page.evaluate(`(() => {
    const { drawn, shadow, outside } = window.port
    const of = (kind) => drawn.find((entry) => entry.kind === kind)
    const own = of("section").content.querySelector("#own")
    return [
      of("stack").element.getRootNode() === shadow,
      of("stack").content.host.parentNode === outside,
      of("stack").content.contains(of("section").element),
      of("stack").content.contains(of("field").element),
      own !== null,
    ]
  })()`), [true, true, true, true, true])
  const input = page.locator("input")
  // A character at a time: each one comes back through the author's state before the next.
  for (const end of [1, 2, 3, 4, 5]) {
    await input.press("typed".charAt(end - 1))
    await page.locator("#own", { hasText: "typed".slice(0, end) }).waitFor()
  }
  assert.equal(await input.inputValue(), "typed")
  assert.equal(await page.locator("#own").textContent(), "typed")
  assert.equal(await input.evaluate((node) => node.matches(":focus")), true)
  await page.evaluate("window.unmount()")
  assert.equal(await page.evaluate("window.port.outside.childNodes.length"), 0)
  assert.deepEqual(await page.evaluate("window.port.failures"), [])
})

test("an error of the view reaches the Host once and `mount` does not throw", async (context) => {
  const plugin = await author({
    "first.tsx": `export default function View(): null { throw new Error("first drawing") }`,
    "later.tsx": `import { useState } from "react"
      export default function View() {
        const [broken, setBroken] = useState(false)
        if (broken) throw new Error("after a click")
        return <button id="break" onClick={() => setBroken(true)}>break</button>
      }`,
  })
  context.after(plugin.remove)
  const served = new Map([["host.js", flatHost]])
  for (const name of ["first", "later"]) served.set(`${name}.js`, text((await plugin.build(`${name}.tsx`)).files, ".web.js"))
  const page = await openPage(context, served)
  if (page === undefined) return
  await page.evaluate(start("first.js", "host.js"))
  assert.deepEqual(await page.evaluate("window.port.failures"), ["first drawing"])
  await page.evaluate("window.port.failures.length = 0")
  await page.evaluate(start("later.js", "host.js"))
  await page.click("#break")
  await page.waitForFunction("window.port.failures.length > 0")
  assert.deepEqual(await page.evaluate("window.port.failures"), ["after a click"])
})

test("shared.js runs on the React of the application", async (context) => {
  const plugin = await author(component)
  context.after(plugin.remove)
  const { files } = await plugin.build("view.tsx")
  await writeFile(join(plugin.root, "shared.js"), text(files, ".shared.js"))
  await writeFile(join(plugin.root, "app.ts"), `
    import { createElement } from "react"
    import { createRoot } from "react-dom/client"
    import { flushSync } from "react-dom"
    import { ComponentsProvider } from "@extension-foundation/core/ui/react"
    import View from "./shared.js"
    const own = (kind: string) => ({ stack: "section", text: "span" })[kind]
    const root = createRoot(document.getElementById("root")!)
    flushSync(() => root.render(createElement(ComponentsProvider, { resolve: own }, createElement(View, { ctx: { name: "App" } }))))`)
  const app = await build({
    absWorkingDir: plugin.root, entryPoints: ["app.ts"], bundle: true, format: "esm", write: false, metafile: true,
    define: { "process.env.NODE_ENV": `"production"` },
  })
  const copies = Object.keys(app.metafile.inputs).filter((path) => path.endsWith("/react/cjs/react.production.js"))
  assert.equal(copies.length, 1)
  const page = await openPage(context, new Map([["app.js", app.outputFiles[0]!.text]]))
  if (page === undefined) return
  await page.addScriptTag({ url: `${origin}/app.js`, type: "module" })
  await page.click("#more")
  assert.equal(await page.locator("#more").textContent(), "1")
  assert.equal(await page.locator("section > #title").textContent(), "App")
})

test("equal class and animation names of two plugins do not meet on one page", async (context) => {
  const plugin = await author({
    "one.tsx": `import s from "./one.module.css"; export default () => <p id="one" className={s.title}>one</p>`,
    "one.module.css": `.title { color: rgb(1, 1, 1); animation: spin 1s infinite } @keyframes spin { to { rotate: 1turn } }`,
    "two.tsx": `import s from "./two.module.css"; export default () => <p id="two" className={s.title}>two</p>`,
    "two.module.css": `.title { --animate-spin: spin 2s infinite; color: rgb(2, 2, 2); animation: var(--animate-spin) }
      @keyframes spin { to { scale: 2 } }`,
  })
  context.after(plugin.remove)
  const served = new Map([["host.js", flatHost]])
  for (const name of ["one", "two"]) {
    const { files } = await plugin.build(`${name}.tsx`, { pluginId: `${name}/plugin` })
    served.set(`${name}.js`, text(files, ".web.js"))
    served.set(`${name}.css`, text(files, ".css"))
  }
  const page = await openPage(context, served)
  if (page === undefined) return
  for (const name of ["one", "two"]) {
    await page.addStyleTag({ url: `${origin}/${name}.css` })
    await page.evaluate(`document.body.append(Object.assign(document.createElement("div"), { id: "root-${name}" }))`)
    await page.evaluate(`(async () => {
      const [view, port] = await Promise.all([import("${origin}/${name}.js"), import("${origin}/host.js")])
      view.mount(document.getElementById("root-${name}"), {}, port.host)
    })()`)
  }
  const styled = (id: string) => page.locator(id).evaluate((node) => ({
    color: getComputedStyle(node).color,
    classes: node.className,
    animations: node.getAnimations().map((animation) => (animation as CSSAnimation).animationName),
  }))
  const [one, two] = [await styled("#one"), await styled("#two")]
  assert.deepEqual([one.color, two.color], ["rgb(1, 1, 1)", "rgb(2, 2, 2)"])
  assert.notEqual(one.classes, two.classes)
  assert.equal(one.animations.length, 1)
  assert.equal(two.animations.length, 1)
  assert.notEqual(one.animations[0], two.animations[0])
})

test("delayed field applies only the owner's current receipt or explicit reset", async (context) => {
  const plugin = await author({
    "view.tsx": `import { Field, Stack } from "@extension-foundation/core/ui/react"
      import type { EditControls, EditIntent, EditReceipt } from "@extension-foundation/core/ui"
      import { useRef, useState } from "react"
      export default function View() {
        const [snapshot, setSnapshot] = useState<{ value: string; intent?: EditIntent }>({ value: "" })
        const receipts = useRef<EditReceipt[]>([])
        const controls = useRef<EditControls>(null)
        return <Stack><Field type="text" label="f" mode="delayed" value={snapshot.value} intent={snapshot.intent}
          {...({ editTransition: "reset" } as object)} onReady={value => { controls.current = value }} onChange={(_value, receipt) => { receipts.current.push(receipt) }} />
          <button id="old" onClick={() => setSnapshot({ value: "old", intent: { kind: "ack", receipt: receipts.current[0]! } })}>old</button>
          <button id="latest" onClick={() => setSnapshot({ value: "corrected", intent: { kind: "ack", receipt: receipts.current[1]! } })}>latest</button>
          <button id="reset" onClick={() => setSnapshot({ value: "reset", intent: { kind: "reset", reset: controls.current!.reset() } })}>reset</button>
        </Stack>
      }`,
  })
  context.after(plugin.remove)
  const { files } = await plugin.build("view.tsx")
  const page = await openPage(context, new Map([["web.js", text(files, ".web.js")], ["host.js", shadowHost]]))
  if (page === undefined) return
  await page.evaluate(start("web.js", "host.js"))
  const input = page.locator("input")
  const presentation = () => page.evaluate("window.port.drawn.find(entry => entry.kind === 'field').presentation")
  assert.deepEqual(await presentation(), { value: "", transition: "unchanged", marked: true, leaked: false })
  await input.press("a")
  await input.press("b")
  await page.click("#old")
  assert.equal(await input.inputValue(), "ab")
  assert.deepEqual(await presentation(), { value: "ab", transition: "unchanged", marked: true, leaked: false })
  await page.click("#latest")
  assert.equal(await input.inputValue(), "corrected")
  assert.deepEqual(await presentation(), { value: "corrected", transition: "ack", marked: true, leaked: false })
  await page.click("#reset")
  assert.equal(await input.inputValue(), "reset")
  assert.deepEqual(await presentation(), { value: "reset", transition: "reset", marked: true, leaked: false })
  await page.evaluate("window.unmount()")
  assert.deepEqual(await page.evaluate("window.port.failures"), [])
})
