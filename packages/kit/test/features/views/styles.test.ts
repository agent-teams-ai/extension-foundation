import assert from "node:assert/strict"
import test from "node:test"
import { author, text } from "./author.ts"

const view = (imports: string): string => `${imports}\nexport default () => null`

async function css(files: Readonly<Record<string, string>>, options?: Parameters<Awaited<ReturnType<typeof author>>["build"]>[1]) {
  const plugin = await author(files)
  try {
    const built = await plugin.build("view.tsx", options)
    return { css: text(built.files, ".css"), shared: text(built.files, ".shared.js") }
  } finally {
    await plugin.remove()
  }
}

test("classes of a module file are renamed per plugin and per file, plain classes are kept", async () => {
  const files = {
    "view.tsx": `import a from "./a.module.css"\nimport b from "./b.module.css"\nimport "./plain.css"
      export default () => <p className={a.title + b.title} />`,
    "a.module.css": `.title { color: red }`,
    "b.module.css": `.title { color: blue }`,
    "plain.css": `.title { color: green }`,
  }
  const one = await css(files, { pluginId: "one/plugin" })
  const two = await css(files, { pluginId: "two/plugin" })
  const names = (sheet: string) => [...sheet.matchAll(/\.(p[0-9a-f]{8}_[\w-]+_title)/g)].map((match) => match[1])
  assert.equal(new Set([...names(one.css), ...names(two.css)]).size, 4)
  assert.match(one.css, /\.title\s*\{/)
  for (const name of names(one.css)) assert.ok(one.shared.includes(`"${name}"`), "the script has the same names")
})

test("animations and fonts of this CSS are renamed with every reference", async () => {
  const { css: sheet } = await css({
    "view.tsx": view(`import "./a.css"`),
    "a.css": `
      :where(.x) { --animate-spin: spin 1s linear infinite }
      .a { animation: var(--animate-spin) }
      .b { animation-name: spin }
      .c { font-family: Own, Arial }
      .d { font: bold 12px/1.5 "Own", sans-serif }
      .e { font-family: Arial; animation: elsewhere 1s }
      .f { --stack: Own; font-family: var(--stack) }
      .g { --unrelated: spin }
      @keyframes spin { to { rotate: 1turn } }
      @font-face { font-family: Own; src: local("Arial") }`,
  })
  const prefix = /@keyframes (p[0-9a-f]{8}_)spin/.exec(sheet)?.[1]
  assert.ok(prefix, sheet)
  assert.match(sheet, new RegExp(`--animate-spin:\\s*${prefix}spin 1s`))
  assert.match(sheet, new RegExp(`animation-name:\\s*${prefix}spin`))
  assert.equal([...sheet.matchAll(new RegExp(`["']?${prefix}Own`, "g"))].length, 4, sheet)
  assert.match(sheet, /--unrelated:\s*spin/)
  assert.match(sheet, /font-family:\s*Arial;\s*animation:\s*1s elsewhere/)
  assert.ok(!sheet.includes(`${prefix}Arial`) && !sheet.includes(`${prefix}elsewhere`))
})

test("`@property` and `@font-face` stand in the marked first part", async () => {
  const { css: sheet } = await css({
    "view.tsx": view(`import "./a.css"`),
    "a.css": `.a { color: red }
      @property --turn { syntax: "<angle>"; inherits: false; initial-value: 0deg }
      @font-face { font-family: Own; src: local("Arial") }`,
  })
  const [first, rest] = sheet.split("/* view */")
  assert.ok(first !== undefined && first.startsWith("/* document */") && rest !== undefined, sheet)
  assert.ok(first.includes("@property --turn") && first.includes("@font-face") && !first.includes(".a"))
  assert.ok(rest.includes(".a") && !rest.includes("@property") && !rest.includes("@font-face"))
})

test("rules on the page are refused for shared styles only", async () => {
  for (const selector of ["body", "html .a", ":root", ".a:is(body *)"]) {
    const files = { "view.tsx": view(`import "./a.css"`), "a.css": `${selector} { color: red }` }
    await assert.rejects(css(files), /page-style/, selector)
    assert.ok((await css(files, { styles: "own" })).css.includes("red"))
  }
})

test("a view without styles has no style file", async (context) => {
  const plugin = await author({ "view.tsx": `export default () => null` })
  context.after(plugin.remove)
  const built = await plugin.build("view.tsx")
  assert.equal(built.view.style, undefined)
  assert.ok(![...built.files.keys()].some((path) => path.endsWith(".css")))
})

test("a `var()` without a fallback stays beside a renamed name", async () => {
  const { css: sheet } = await css({
    "view.tsx": view(`import "./a.css"`),
    "a.css": `.a { animation: spin var(--duration) }
      .b { font-family: Own, var(--rest) }
      .c { font: var(--size) Own }
      @keyframes spin { to { rotate: 1turn } }
      @font-face { font-family: Own; src: local("Arial") }`,
  })
  assert.match(sheet, /animation:\s*p[0-9a-f]{8}_spin var\(--duration\)/)
  assert.match(sheet, /font-family:\s*p[0-9a-f]{8}_Own, var\(--rest\)/)
  assert.match(sheet, /font:\s*var\(--size\) p[0-9a-f]{8}_Own/)
})

test("`composes` is followed through every step", async () => {
  const { css: sheet, shared } = await css({
    "view.tsx": `import s from "./a.module.css"; export default () => <p className={s.top} />`,
    "a.module.css": `.base { color: red } .middle { composes: base; margin: 0 } .top { composes: middle; padding: 0 }`,
  })
  const name = (local: string) => new RegExp(`\\.(p[0-9a-f]{8}_[\\w-]+_${local})`).exec(sheet)?.[1]
  const all = [name("top"), name("middle"), name("base")]
  assert.ok(all.every((one) => one !== undefined), sheet)
  assert.ok(shared.includes(`"${all.join(" ")}"`), shared)
})
