import assert from "node:assert/strict"
import test from "node:test"
import { checkPlugin } from "../../../src/features/authoring/index.ts"
import { codes, plugin, read } from "./support.ts"
import type { Plugin } from "./support.ts"

const APP = `import { defineCapability, defineNeeds, defineOperation } from "@extension-foundation/core"
import { Type } from "typebox"
const shape = { input: Type.Object({}), output: Type.String() }
export const readProjects = defineCapability("app/projects.read", { ...shape, effect: "read" })
export const writeProjects = defineCapability("app/projects.write", { ...shape, effect: "change" })
export const readNeeds = defineNeeds(readProjects)
export const sync = defineOperation("acme/sample/sync", { ...shape, uses: [writeProjects] })
`

const EXPECTS_READ = `import type { Ctx } from "@extension-foundation/core"
import type { readNeeds } from "./app.ts"
export async function run(_input: {}, ctx: Ctx<{ needs: typeof readNeeds }>) { return ctx.projects.read({}) }
`

const extend = async ({ folder, write }: Plugin, contribution: string, imports: string): Promise<void> => {
  const text = await read(folder, "plugin.ts")
  await write("plugin.ts", text.replace("export default", `${imports}\nexport default`)
    .replace("contributes: [", `contributes: [\n    ${contribution},`))
}

/** A background job that needs the given capabilities and runs the given code. */
const job = async (code: string, needs = "readProjects"): Promise<Plugin> => {
  const created = await plugin()
  await created.write("app.ts", APP)
  await created.write("job-needs.ts", `import { defineNeeds } from "@extension-foundation/core"
import { countUp } from "./contract.ts"
import { readProjects, writeProjects } from "./app.ts"
export const jobNeeds = defineNeeds(${needs})
`)
  await created.write("job.ts", `import type { Ctx } from "@extension-foundation/core"
import type { jobNeeds } from "./job-needs.ts"
${code}
`)
  await extend(created, `schedule.add("job", { every: "1h", uses: jobNeeds, run: () => import("./job.ts") })`,
    `import { schedule } from "@extension-foundation/core"\nimport { jobNeeds } from "./job-needs.ts"`)
  return created
}

const RUN = "export async function run(ctx: Ctx<{ needs: typeof jobNeeds }>)"

const used = {
  "by destructuring": `${RUN} { const { projects } = ctx; await projects.read({}) }`,
  "by a string key": `${RUN} { await ctx["projects"]["read"]({}) }`,
  "in a helper file": `import { load } from "./helper.ts"\n${RUN} { await load(ctx) }`,
  "under a computed key": `${RUN} { const key: "projects" = "projects"; await ctx[key].read({}) }`,
}

for (const [how, code] of Object.entries(used)) {
  test(`a need that is used ${how} gives no warning`, async () => {
    const created = await job(code)
    await created.write("helper.ts", `import type { Ctx } from "@extension-foundation/core"
import type { jobNeeds } from "./job-needs.ts"
export const load = (ctx: Ctx<{ needs: typeof jobNeeds }>) => ctx.projects.read({})
`)
    const answer = await checkPlugin(created)
    assert.deepEqual(codes(answer), [], JSON.stringify(answer))
  })
}

test("an operation that is called under another name is used", async () => {
  const created = await job(`import { countUp as up } from "./contract.ts"\n${RUN} { await ctx.call(up, {}) }`, "countUp")
  assert.deepEqual(codes(await checkPlugin(created)), [])
})

test("naming a need in needs.ts is not using it", async () => {
  const created = await job(`import { jobNeeds as all } from "./job-needs.ts"
${RUN} { void all; await ctx.projects.read({}) }`, "readProjects, writeProjects")
  const answer = await checkPlugin(created)
  assert.deepEqual(codes(answer), ["unused-need"], JSON.stringify(answer))
  assert.equal(answer.warnings.length, 1)
  assert.equal(answer.warnings[0]?.at, "acme/sample/job")
  assert.match(answer.warnings[0]?.message ?? "", /app\/projects\.write.*job\.ts/u)
})

const missing = async (contribution: string, imports: string, file: string, code: string) => {
  const created = await plugin()
  await created.write("app.ts", APP)
  await created.write("extra.ts", code)
  await extend(created, contribution, `${imports}\n`)
  const answer = await checkPlugin(created)
  assert.deepEqual(codes(answer), ["missing-need"], `${file} ${JSON.stringify(answer)}`)
  return answer.problems[0]
}

test("missing-need: a file of an operation asks for a need that the operation does not declare", async () => {
  const found = await missing(`sync.handle("sync-main", { run: () => import("./extra.ts") })`,
    `import { sync } from "./app.ts"`, "operation", EXPECTS_READ)
  assert.match(found?.message ?? "", /missing in the operation/u)
})

test("missing-need: a view asks for a need or an input that it does not get", async () => {
  const found = await missing(`tabs.add("page", { title: "Page", view: () => import("./extra.ts") })`,
    `import { definePoint, tab } from "@extension-foundation/core"
import { Type } from "typebox"
const tabs = definePoint("acme/sample/tabs", { kind: tab, input: Type.Object({}) })`, "view",
    `import type { Ctx } from "@extension-foundation/core"
import type { readNeeds } from "./app.ts"
export const mount = (_element: unknown, _ctx: Ctx<{ needs: typeof readNeeds }>): void => {}
`)
  assert.match(found?.fix ?? "", /uses.*input/u)
})

test("a plugin without displayName is named after its ID, with a warning", async () => {
  const created = await plugin()
  const data = JSON.parse(await read(created.folder, "package.json")) as { displayName?: string }
  assert.equal(data.displayName, "Sample")
  delete data.displayName
  await created.write("package.json", JSON.stringify(data))
  const answer = await checkPlugin(created)
  assert.equal(answer.ok, true)
  assert.deepEqual(codes(answer), ["missing-title"])
})
