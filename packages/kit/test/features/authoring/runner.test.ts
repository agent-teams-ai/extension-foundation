import assert from "node:assert/strict"
import { access, mkdir, symlink, writeFile } from "node:fs/promises"
import { join } from "node:path"
import test from "node:test"
import { checkPlugin, packPlugin, runProbe, runStepsInSandbox } from "../../../src/features/authoring/index.ts"
import { codes, plugin, read, temporary, writer } from "./support.ts"

const limitMs = 15_000
const probe = { at: "plugin.ts", subject: "the plugin", files: "plugin.ts", limitMs, trustProject: true }

test("a project cannot authorize its own compiler or output", async () => {
  const folder = await temporary()
  const { write } = writer(folder)
  await write("package.json", JSON.stringify({ version: "1.0.0", trustProject: true }))
  await write("node_modules/typescript/package.json", JSON.stringify({ version: "7.0.2" }))
  await write("node_modules/typescript/bin/tsc", `require("node:fs").writeFileSync("started", "yes")`)
  const out = join(folder, "out")
  for (const result of [await checkPlugin({ folder }), await packPlugin({ folder, out })]) {
    assert.deepEqual(codes(result), ["project-trust-required"])
    assert.equal(result.ok, false)
  }
  await assert.rejects(access(join(folder, "started")), { code: "ENOENT" })
  await assert.rejects(access(out), { code: "ENOENT" })
  const aborted = await checkPlugin({ folder, trustProject: true, signal: AbortSignal.abort() })
  assert.deepEqual(codes(aborted), ["cancelled"])
  await assert.rejects(access(join(folder, "started")), { code: "ENOENT" })
})

test("neither imports nor step examples inherit their parent's environment", async () => {
  const folder = await temporary()
  const key = "KIT_TEST_PARENT_ONLY"
  process.env[key] = "synthetic"
  try {
    const result = await runProbe({
      ...probe, folder,
      entry: (marker) => `process.stdout.write("\\n" + ${JSON.stringify(marker)} + JSON.stringify({
        leaked: Object.hasOwn(process.env, "KIT_TEST_PARENT_ONLY") || Object.hasOwn(process.env, "npm_execpath"),
      }))`,
    })
    assert.deepEqual(result, { reported: { leaked: false } })
    const file = "steps/notes.first.js"
    const example = `const step = { kind: "step", examples: [1], down: value => value,
      up: value => { if (Object.hasOwn(process.env, "KIT_TEST_PARENT_ONLY")) throw Error("inherited"); return value } }
      export default Object.defineProperty(step, Symbol.for("extension-foundation.described"), { value: true })`
    const steps = await runStepsInSandbox({
      trustProject: true, limitMs, files: new Map([[file, new TextEncoder().encode(example)]]),
      states: [{ state: "acme/sample/notes", schema: {}, steps: [{ name: "first", file }] }],
    })
    assert.deepEqual(steps, { findings: [] })
  } finally {
    delete process.env[key]
  }
})

test("a failed exit, duplicate or incomplete frame and excess output never report success", async () => {
  const folder = await temporary()
  for (const printed of [
    "send(); process.exitCode = 2", "send(); send()", "send('{')", "process.stdout.write('x'.repeat(4 * 1024 * 1024)); send()",
  ]) {
    const result = await runProbe({
      ...probe, folder,
      entry: (marker) => `const send = (text = '{}') => process.stdout.write("\\n" + ${JSON.stringify(marker)} + text)
        process.stderr.write("private diagnostic")
        ${printed}`,
    })
    assert.ok("problems" in result)
    assert.deepEqual(result.problems.map(({ code }) => code), ["bad-report"])
    assert.doesNotMatch(JSON.stringify(result), /private diagnostic/u)
  }
})

test("staging requires the exact complete inventory of steps", async () => {
  const name = "first"
  const file = "steps/s.first.js"
  const bytes = new TextEncoder().encode("export default {}")
  for (const [path, files] of [
    [file, new Map<string, Uint8Array>()],
    [file, new Map([[file, bytes], ["steps/extra.js", bytes]])],
    ["another.js", new Map([["another.js", bytes]])],
  ] as const) {
    const result = await runStepsInSandbox({
      trustProject: true, limitMs, files,
      states: [{ state: "example/plugin/s", schema: {}, steps: [{ name, file: path }] }],
    })
    assert.ok("problems" in result)
    assert.deepEqual(result.problems.map(({ code }) => code), ["bad-report"])
  }
})

test("a bad plugin report cannot publish a file", async () => {
  const { folder, write } = await plugin()
  const original = await read(folder, "plugin.ts")
  const out = join(folder, "out")
  for (const body of [
    `Object.assign(JSON, { stringify: () => '{"ok":true}' })`,
    `Object.assign(JSON, { stringify: () => '{"ok":false,"problems":[],"effects":[]}' })`,
    `declare const process: { exitCode: number }\nprocess.exitCode = 2`,
  ]) {
    await write("plugin.ts", `${original}\n${body}\n`)
    const answer = await packPlugin({ folder, out, trustProject: true })
    assert.deepEqual(codes(answer), ["bad-report"], JSON.stringify(answer))
    await assert.rejects(access(out), { code: "ENOENT" })
  }
})

test("a dynamic loader cannot send the parent outside the project through a linked directory", async () => {
  const { folder, write } = await plugin()
  const target = join(await temporary(), "external")
  await mkdir(target)
  await writeFile(join(target, "load.ts"), "export async function run() { return 1 }\n")
  await symlink(target, join(folder, "linked"), "junction")
  await write("plugin.ts", (await read(folder, "plugin.ts")).replace('import("./count-up.ts")', 'import("./linked/load.ts")'))
  const answer = await checkPlugin({ folder, trustProject: true })
  assert.ok(codes(answer).includes("bad-report"), JSON.stringify(answer))
})
