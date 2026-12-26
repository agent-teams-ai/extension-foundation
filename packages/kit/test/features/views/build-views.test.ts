import assert from "node:assert/strict"
import { join } from "node:path"
import test from "node:test"
import { fileURLToPath } from "node:url"
import { gzipSync } from "node:zlib"
import { author, text } from "./author.ts"
import { component, mounted } from "./sources.ts"

const scratch = fileURLToPath(new URL("../../../.cache/", import.meta.url))

test("a default export gives the two forms and the styles", async (context) => {
  const plugin = await author(component)
  context.after(plugin.remove)
  const { files, view } = await plugin.build("view.tsx")
  assert.deepEqual([...files.keys()], ["views/panel.1.web.js", "views/panel.1.shared.js", "views/panel.1.css"])
  assert.deepEqual(view, {
    web: "views/panel.1.web.js", shared: "views/panel.1.shared.js", style: "views/panel.1.css",
    react: ">=19.3.1 <20", html: true,
  })
  const shared = text(files, ".shared.js")
  const imported = [...shared.matchAll(/^import .*?from "([^"]+)";$/gm)].map((match) => match[1])
  assert.deepEqual([...new Set(imported)].sort(), ["@extension-foundation/core/ui/react", "react", "react/jsx-runtime"])
  const web = text(files, ".web.js")
  assert.ok(!/^import/m.test(web), "web.js stands alone")
  assert.ok(!web.includes(plugin.root))
})

test("React from a pnpm catalog gives the range of the installed version", async (context) => {
  const plugin = await author(component, { react: "catalog:", "react-dom": "catalog:" })
  context.after(plugin.remove)
  assert.equal((await plugin.build("view.tsx")).view.react, ">=19.3.1 <20")
})

test("a `mount` export gives only web.js and no React range", async (context) => {
  const plugin = await author(mounted, {})
  context.after(plugin.remove)
  const { files, view } = await plugin.build("view.ts", { name: "raw", index: 2 })
  assert.deepEqual([...files.keys()], ["views/raw.2.web.js"])
  assert.deepEqual(view, { web: "views/raw.2.web.js", html: false })
})

test("both exports are refused and the file is named", async (context) => {
  const plugin = await author({ "both.ts": `export default () => null; export function mount() {}` })
  context.after(plugin.remove)
  await assert.rejects(plugin.build("both.ts"), /both\.ts/)
})

test("lowercase tags are found in every file of the author, and only there", async (context) => {
  const plugin = await author({
    "plain.tsx": `import { Stack, Text } from "@extension-foundation/core/ui/react"
      export default () => <Stack><Text>{"<div>"}</Text></Stack>`,
    "deep.tsx": `import { Part } from "./part.tsx"; export default () => <Part />`,
    "part.tsx": `export const Part = () => <svg />`,
  })
  context.after(plugin.remove)
  assert.equal((await plugin.build("plain.tsx")).view.html, false)
  assert.equal((await plugin.build("deep.tsx")).view.html, true)
})

test("the author must declare React and have react-dom", async (context) => {
  const unbounded = await author(component, { react: "latest", "react-dom": "latest" })
  // Outside the repository nothing resolves by walking up.
  const bare = await author({ "view.tsx": `export default () => null` }, { react: "^19.3.1" }, (await import("node:os")).tmpdir())
  context.after(unbounded.remove)
  context.after(bare.remove)
  await assert.rejects(unbounded.build("view.tsx"), /react/)
  await assert.rejects(bare.build("view.tsx"), /react-dom/)
})

test("the same source in two folders gives equal bytes", async (context) => {
  const first = await author(component, undefined, join(scratch, "one"))
  const second = await author(component, undefined, join(scratch, "two"))
  context.after(first.remove)
  context.after(second.remove)
  const [left, right] = [await first.build("view.tsx"), await second.build("view.tsx")]
  assert.deepEqual([...left.files], [...right.files])
  assert.deepEqual(left.view, right.view)
})

test("web.js of a simple view is small", async (context) => {
  const plugin = await author(component)
  context.after(plugin.remove)
  const web = (await plugin.build("view.tsx")).files.get("views/panel.1.web.js")
  assert.ok(web)
  const size = gzipSync(web).byteLength
  context.diagnostic(`web.js gzip: ${size} bytes`)
  assert.ok(size <= 80 * 1024, `web.js is ${size} bytes after gzip`)
})

test("a component whose shared form could not load is refused", async (context) => {
  const portal = await author({
    "view.tsx": `import { createPortal } from "react-dom"; export default () => createPortal("x", document.body)`,
  })
  const required = await author({
    "view.tsx": `import { name } from "./old.cjs"; export default () => <p>{name}</p>`,
    "old.cjs": `exports.name = require("react").version`,
  })
  context.after(portal.remove)
  context.after(required.remove)
  await assert.rejects(portal.build("view.tsx"), /shared-require/)
  await assert.rejects(required.build("view.tsx"), /shared-require/)
})
