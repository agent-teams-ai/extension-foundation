import assert from "node:assert/strict"
import { mkdir } from "node:fs/promises"
import { join } from "node:path"
import test from "node:test"
import { checkPlugin, packPlugin, runStepsInSandbox } from "../../../src/features/authoring/index.ts"
import { codes, openArchive, plugin, read } from "./support.ts"
import type { Plugin } from "./support.ts"

const stepOf = (parts: string): string => `import { defineStep } from "@extension-foundation/core"
export default defineStep<number, number>({ ${parts} })
`
const STEP = stepOf("up: (old) => old + 1, down: (now) => now - 1, examples: [1, 2]")
const BY_HAND = `import type { Step } from "@extension-foundation/core"
const step: Step<number, number> = { up: (old) => old, down: "not-possible", examples: [1] }
export default step
`
const NO_DEFAULT = `export default undefined as never
`

const stepped = async (created: Plugin, files: Readonly<Record<string, string>>): Promise<void> => {
  const steps = Object.keys(files).map((name) => `"${name}": () => import("./steps/${name}.ts")`)
  for (const [name, text] of Object.entries(files)) await created.write(`steps/${name}.ts`, text)
  await created.write("state.ts", `${await read(created.folder, "state.ts")}
export const board = defineState("acme/sample/board", { value: Type.Integer(), initial: 0, steps: { ${steps.join(", ")} } })
`)
}

test("a state with two steps is packed with two files", async () => {
  const created = await plugin()
  await stepped(created, { second: STEP, first: STEP })
  const out = join(created.folder, "..", "out")
  await mkdir(out)
  const { file = "", ok, problems } = await packPlugin({ trustProject: true, folder: created.folder, out })
  assert.ok(ok, JSON.stringify(problems))
  const opened = await openArchive(file)
  const manifest = opened.manifest as unknown as {
    readonly state: readonly { readonly id: string; readonly steps?: unknown }[]
    readonly files: readonly { readonly path: string; readonly purpose: string; readonly digest: string }[]
  }
  assert.deepEqual(manifest.state.find(({ id }) => id === "acme/sample/board")?.steps, [
    { name: "second", file: "steps/board.second.js" }, { name: "first", file: "steps/board.first.js" },
  ])
  const built = manifest.files.filter(({ path }) => path.startsWith("steps/"))
  assert.deepEqual(built.map(({ path, purpose }) => [path, purpose]), [["steps/board.first.js", "logic"], ["steps/board.second.js", "logic"]])
  assert.ok(built.every(({ digest }) => /^sha256:[0-9a-f]{64}$/u.test(digest)))
})

const refused = async (created: Plugin, code: string, file: string): Promise<void> => {
  const answer = await checkPlugin(created)
  assert.deepEqual(codes(answer), [code], JSON.stringify(answer))
  const [problem] = answer.problems
  assert.ok(problem !== undefined && problem.at === file && problem.fix.length > 0, JSON.stringify(answer))
}

for (const [name, text] of [["not made by defineStep", BY_HAND], ["without a default export", NO_DEFAULT]] as const) {
  test(`a step ${name} is refused`, async () => {
    const created = await plugin()
    await stepped(created, { first: text })
    await refused(created, "step-shape", "steps/first.ts")
  })
}

const wrong: readonly (readonly [string, string, string])[] = [
  ["a wrong down", "step-example", "up: (old) => old + 1, down: (now) => now, examples: [1]"],
  ["a failing up", "step-example", "up: () => { throw new Error(\"no\") }, down: (now) => now, examples: [1]"],
  ["a result that does not fit the state", "step-result", "up: (old) => old + 0.5, down: (now) => now - 0.5, examples: [1]"],
]

for (const [name, code, parts] of wrong) {
  test(`a step with ${name} is refused`, async () => {
    const created = await plugin()
    await stepped(created, { first: stepOf(parts) })
    await refused(created, code, "steps/first.ts")
  })
}

test("a one-way step is a warning and says so in the manifest", async () => {
  const created = await plugin()
  await stepped(created, { first: stepOf("up: (old) => old, down: \"not-possible\", examples: [1]"), second: STEP })
  const answer = await checkPlugin(created)
  assert.ok(answer.ok, JSON.stringify(answer))
  assert.deepEqual(answer.warnings.map(({ code, at }) => [code, at]), [["step-one-way", "steps/first.ts"]])
  const out = join(created.folder, "..", "out")
  await mkdir(out)
  const { file = "" } = await packPlugin({ trustProject: true, folder: created.folder, out })
  const opened = await openArchive(file)
  const manifest = opened.manifest as unknown as { readonly state: readonly { readonly id: string; readonly steps?: unknown }[] }
  assert.deepEqual(manifest.state.find(({ id }) => id === "acme/sample/board")?.steps, [
    { name: "first", file: "steps/board.first.js", oneWay: true }, { name: "second", file: "steps/board.second.js" },
  ])
})

test("a step that imports a view is refused", async () => {
  const created = await plugin()
  await created.write("views/label.ts", "export const label = 1\n")
  await stepped(created, { first: `import { label } from "../views/label.ts"\n${STEP}export const used = label\n` })
  await refused(created, "logic-border", "steps/first.ts")
})

test("a file of a contribution without run is refused", async () => {
  const created = await plugin()
  await created.write("count-up.ts", "export declare const run: () => Promise<number>\n")
  await refused(created, "contribution-without-run", "count-up.ts")
})

const built = (up: string): Uint8Array => new TextEncoder().encode(`
const step = { kind: "step", up: ${up}, down: "not-possible", examples: [1] }
export default Object.defineProperty(step, Symbol.for("extension-foundation.described"), { value: true })
`)

const run = (files: Readonly<Record<string, string>>, limitMs: number) => runStepsInSandbox({
  trustProject: true, limitMs,
  files: new Map(Object.entries(files).map(([name, up]) => [`steps/s.${name}.js`, built(up)])),
  states: [{ state: "a/p/s", schema: {}, steps: Object.keys(files).map((name) => ({ name, file: `steps/s.${name}.js` })) }],
})

test("a step that never ends is named", async () => {
  for (const up of ["(old) => { for (;;) {} }", "(old) => new Promise(() => {})"]) {
    const result = await run({ first: "(old) => old", second: up }, 3_000)
    assert.ok("findings" in result, JSON.stringify(result))
    assert.deepEqual(result.findings.map(({ code, step, file }) => [code, step, file]), [["step-example", "second", "steps/s.second.js"]])
  }
})

test("a step that reaches outside is refused", async () => {
  const result = await run({ first: "(old) => { void fetch(\"https://example.com\"); return old }" }, 30_000)
  assert.ok("problems" in result, JSON.stringify(result))
  assert.deepEqual(result.problems.map(({ code, message }) => [code, message]), [["effect-at-import", "a step called fetch"]])
})
