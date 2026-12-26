import assert from "node:assert/strict"
import { readdir, rm, unlink, writeFile } from "node:fs/promises"
import { join } from "node:path"
import test from "node:test"
import { checkPlugin, createPlugin, packPlugin } from "../../../src/features/authoring/index.ts"
import type { Answer } from "../../../src/features/authoring/index.ts"
import { codes, plugin, read, temporary } from "./support.ts"
import type { Plugin } from "./support.ts"

const only = (answer: Answer, code: string): void => {
  assert.deepEqual(codes(answer), [code], JSON.stringify(answer))
  for (const found of [...answer.problems, ...answer.warnings]) {
    assert.ok(found.at.length > 0 && found.fix.length > 0, JSON.stringify(found))
  }
}

const broken = (name: string, code: string, change: (plugin: Plugin) => Promise<void>, universal = false) =>
  test(name, async () => {
    const created = await plugin({ universal })
    await change(created)
    only(await checkPlugin(created), code)
  })

test("folder-not-empty", async () => {
  const folder = await temporary()
  await writeFile(join(folder, "mine.txt"), "mine")
  only(await createPlugin({ folder, id: "acme/sample" }), "folder-not-empty")
})

broken("typescript-missing", "typescript-missing", async ({ folder }) => {
  await unlink(join(folder, "node_modules"))
})

broken("type-error", "type-error", async ({ write }) => {
  await write("count-up.ts", "export const run: number = 'no'\n")
})

const APP = `import { defineCapability } from "@extension-foundation/core"
import { Type } from "typebox"
export const read = defineCapability("app/projects.read", { input: Type.Object({}), output: Type.String(), effect: "read" })
`

const USES_PROJECTS = `import type { Ctx } from "@extension-foundation/core"
import type { needs } from "./app-needs.ts"
export async function run(ctx: Ctx<{ needs: typeof needs }>) { await ctx.projects.read({}) }
`

const scheduled = async ({ folder, write }: Plugin, uses: string, job: string): Promise<void> => {
  await write("app.ts", APP)
  await write("app-needs.ts", `import { defineNeeds } from "@extension-foundation/core"\nimport { read } from "./app.ts"\nexport const needs = defineNeeds(read)\n`)
  await write("job.ts", job)
  const text = await read(folder, "plugin.ts")
  await write("plugin.ts", text
    .replace("import { commands,", "import { commands, schedule,")
    .replace("export default", `import { needs as appNeeds } from "./app-needs.ts"\nexport default`)
    .replace("contributes: [", `contributes: [\n    schedule.add("job", { every: "1h", ${uses}run: () => import("./job.ts") }),`))
}

broken("unused-need", "unused-need", (created) =>
  scheduled(created, "uses: appNeeds, ", "export async function run() {}\n"))

broken("missing-need", "missing-need", (created) => scheduled(created, "", USES_PROJECTS))

broken("logic-border", "logic-border", async ({ folder, write }) => {
  await write("connect/text.ts", "export const text = 1\n")
  const text = await read(folder, "logic/count-up.ts")
  await write("logic/count-up.ts", `import { text } from "../connect/text.ts"\n${text}export const used = text\n`)
}, true)

broken("effect-at-import", "effect-at-import", async ({ folder, write }) => {
  await write("state.ts", `${await read(folder, "state.ts")}void fetch("https://example.com")\n`)
})

broken("missing-contract", "missing-contract", async ({ folder, write }) => {
  await write("../shared.ts", "export const title = \"Count up\"\n")
  const text = await read(folder, "plugin.ts")
  await write("plugin.ts", `import { title } from "../shared.ts"\n${text.replace("title: \"Count up\"", "title")}`)
})

test("page-style", async () => {
  const created = await plugin()
  await created.write("page.tsx", `import "./page.css"\nexport default () => null\n`)
  await created.write("page.css", "body { color: red }\n")
  await created.write("css.d.ts", `declare module "*.css"\n`)
  await created.write("contract.ts", `${await read(created.folder, "contract.ts")}
import { definePoint, tab } from "@extension-foundation/core"
export const tabs = definePoint("acme/sample/tabs", { kind: tab, input: Type.Object({}) })
`)
  const manifest = JSON.parse(await read(created.folder, "package.json")) as { devDependencies: Record<string, string> }
  Object.assign(manifest.devDependencies, { react: "19.3.1", "react-dom": "19.3.1" })
  await created.write("package.json", JSON.stringify(manifest))
  const text = await read(created.folder, "plugin.ts")
  await created.write("plugin.ts", `import { tabs } from "./contract.ts"
${text.replace("contributes: [", `contributes: [\n    tabs.add("page", { title: "Page", view: () => import("./page.tsx") }),`)}`)
  only(await checkPlugin(created), "page-style")
})

test("unknown-loader", async () => {
  const created = await plugin()
  const text = await read(created.folder, "plugin.ts")
  await created.write("plugin.ts", text.replace(`import("./count-up.ts")`, `import(String("./count-up.ts"))`))
  only(await checkPlugin(created), "unknown-loader")
})

test("another TypeScript is only a warning", async () => {
  const created = await plugin()
  const modules = join(created.folder, "node_modules")
  const typescript = JSON.parse(await read(modules, "typescript/package.json")) as Record<string, unknown>
  await rm(modules)
  await created.write("node_modules/typescript/package.json", JSON.stringify({ ...typescript, version: "7.0.0" }))
  await created.write("node_modules/typescript/bin/tsc", "process.exit(0)\n")
  const answer = await checkPlugin(created)
  assert.ok(codes(answer).includes("typescript-version"))
  assert.ok(answer.warnings.some(({ code }) => code === "typescript-version"))
})

broken("logic-border through a file beside logic/", "logic-border", async ({ write }) => {
  await write("shared.ts", `import "react"\n`)
  await write("logic/uses.ts", `import "../shared.ts"\n`)
}, true)

test("a version that is not semver is refused and nothing is written", async () => {
  const created = await plugin()
  const manifest = JSON.parse(await read(created.folder, "package.json")) as object
  await created.write("package.json", JSON.stringify({ ...manifest, version: "1/../../x" }))
  only(await checkPlugin(created), "bad-shape")
  const out = join(await temporary(), "out")
  assert.equal((await packPlugin({ trustProject: true, folder: created.folder, out })).ok, false)
  await assert.rejects(readdir(out))
})

test("a view may import an image and a font", async () => {
  const created = await plugin()
  await created.write("page.tsx", `import image from "./a.png"\nimport font from "./a.woff2"\nexport default () => [image, font].length > 2 ? image : null\n`)
  await created.write("assets.d.ts", `declare module "*.png"\ndeclare module "*.woff2"\n`)
  await created.write("a.png", "png")
  await created.write("a.woff2", "font")
  const manifest = JSON.parse(await read(created.folder, "package.json")) as { devDependencies: Record<string, string> }
  Object.assign(manifest.devDependencies, { react: "19.3.1", "react-dom": "19.3.1" })
  await created.write("package.json", JSON.stringify(manifest))
  await created.write("contract.ts", `${await read(created.folder, "contract.ts")}
import { definePoint, tab } from "@extension-foundation/core"
export const tabs = definePoint("acme/sample/tabs", { kind: tab, input: Type.Object({}) })
`)
  const text = await read(created.folder, "plugin.ts")
  await created.write("plugin.ts", `import { tabs } from "./contract.ts"
${text.replace("contributes: [", `contributes: [\n    tabs.add("page", { title: "Page", view: () => import("./page.tsx") }),`)}`)
  const answer = await checkPlugin(created)
  assert.ok(answer.ok, JSON.stringify(answer))
})
