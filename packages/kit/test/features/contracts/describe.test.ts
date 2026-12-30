import assert from "node:assert/strict"
import test from "node:test"
import { fileURLToPath } from "node:url"
import type { Manifest } from "@extension-foundation/core"
import { checkPlugin } from "../../../src/features/authoring/index.ts"
import { describePackages } from "../../../src/features/contracts/index.ts"
import type { DescribeAnswer, Described } from "../../../src/features/contracts/index.ts"
import { addContract, addPackage, addSourcePackage, codes, fixtureManifest, notesSource, plugin, projectsWithOwner, run, temporary, writer } from "./support.ts"

const cli = fileURLToPath(new URL("../../../src/cli.ts", import.meta.url))

/** The history plugin of the chain, with a state that others may read. */
const readableHistory = async (): Promise<Manifest> => ({
  ...await fixtureManifest("history"),
  state: [{
    id: "bob/history/refreshed", exportName: "refreshed", value: { type: "string" }, initial: "ready", keep: "always",
    for: "person", allow: ["read"],
  }],
})

const EXTRA = `import { defineCapability, defineOperation, definePoint, menuAction, page, panel, settingsSection, spot, widget } from "@extension-foundation/core"
import { defineComponent } from "@extension-foundation/core/ui"
import { Type } from "typebox"
export const web = {
  fetch: defineCapability("tool/web.fetch", {
    input: Type.Object({ url: Type.String() }), output: Type.String(), effect: "send",
    only: { schema: Type.Object({ to: Type.Array(Type.String()) }), required: true },
  }),
}
export const chart = defineComponent("tool/chart", Type.Object({ title: Type.String() }))
export const note = definePoint("tool/app/note", {
  kind: spot, at: ["after", "before"], input: Type.Object({ id: Type.String({ title: "${"long ".repeat(100)}" }) }),
})
export const menu = definePoint("tool/app/menu", { kind: menuAction, input: Type.Object({}) })
export const pages = definePoint("tool/app/pages", { kind: page, input: Type.Object({}) })
export const panels = definePoint("tool/app/panels", { kind: panel, input: Type.Object({}) })
export const sections = definePoint("tool/app/sections", { kind: settingsSection, input: Type.Object({}) })
export const widgets = definePoint("tool/app/widgets", { kind: widget, input: Type.Object({}) })
export const save = defineOperation("tool/app/save", {
  input: Type.Object({ id: Type.String() }), output: Type.Null(), object: "id", allow: ["handle"],
})
`

const listed = (described: readonly Described[]) =>
  described.map((entry) => [entry.id, entry.kind, entry.package, entry.export])

const EXPECTED = [
  ["acme/projects/create-task", "operation", "@acme/projects-contract", "createTask"],
  ["acme/projects/overview", "item", "@acme/projects-contract", "overviewTab"],
  ["acme/projects/tabs", "place", "@acme/projects-contract", "projectTabs"],
  ["app/issues.create", "capability", "@notes/app-contract", "issues.create"],
  ["app/projects.read", "capability", "@notes/app-contract", "projects.read"],
  ["bob/history/entry-panels", "place", "@bob/history-contract", "entryPanels"],
  ["bob/history/refreshed", "state", "@bob/history-contract", "refreshed"],
  ["bob/history/tab", "item", "@bob/history-contract", "historyTab"],
  ["notes/note-saved", "event", "@notes/app-contract", "noteSaved"],
  ["tool/app/menu", "place", "tool-contract", "menu"],
  ["tool/app/note", "place", "tool-contract", "note"],
  ["tool/app/pages", "place", "tool-contract", "pages"],
  ["tool/app/panels", "place", "tool-contract", "panels"],
  ["tool/app/save", "operation", "tool-contract", "save"],
  ["tool/app/sections", "place", "tool-contract", "sections"],
  ["tool/app/widgets", "place", "tool-contract", "widgets"],
  ["tool/chart", "component", "tool-contract", "chart"],
  ["tool/web.fetch", "capability", "tool-contract", "web.fetch"],
]

const STUB = "export async function run(): Promise<never> { throw new Error(\"not written\") }\n"

test("a project cannot authorize its own package imports", async () => {
  const { folder, write } = writer(await temporary())
  await write("package.json", JSON.stringify({ version: "1.0.0", trustProject: true }))
  const answer = await describePackages({ folder })
  assert.deepEqual(codes(answer), ["project-trust-required"])
  assert.equal(answer.ok, false)
  assert.deepEqual(answer.described, [])
})

test("describe lists what the contracts of a folder open, with examples that compile", async () => {
  const { folder, write } = await plugin()
  await addContract(folder, await projectsWithOwner(folder, await fixtureManifest("projects")))
  await addContract(folder, await readableHistory())
  const generatedDefault = await run(["--input-type=module", "--eval",
    'import { refreshed } from "@bob/history-contract"; process.stdout.write(JSON.stringify({ initial: refreshed.initial, frozen: Object.isFrozen(refreshed) }))'], folder)
  assert.deepEqual(JSON.parse(generatedDefault), { initial: "ready", frozen: true })
  await addSourcePackage(folder, "@notes/app-contract", await notesSource())
  await addSourcePackage(folder, "tool-contract", EXTRA)

  const answer = await describePackages({ trustProject: true, folder })
  assert.deepEqual({ ok: answer.ok, complete: answer.complete, problems: answer.problems }, { ok: true, complete: true, problems: [] })
  assert.deepEqual(listed(answer.described), EXPECTED)

  const by = new Map(answer.described.map((entry) => [entry.id, entry]))
  assert.deepEqual(by.get("app/projects.read")?.object, { type: "app/project", id: ["id"] })
  assert.equal(by.get("app/projects.read")?.effect, "read")
  assert.equal(by.get("acme/projects/tabs")?.placeKind, "tab")
  assert.deepEqual(by.get("acme/projects/tabs")?.fields, ["title", "icon"])
  assert.deepEqual(by.get("tool/app/pages")?.fields, ["title", "icon", "path"])
  assert.deepEqual(by.get("bob/history/entry-panels")?.fields, ["title", "icon"])
  assert.equal(by.get("bob/history/entry-panels")?.example,
    'import { entryPanels } from "@bob/history-contract"\nentryPanels.add("my-item", { title: "My title", view: () => import("./view.tsx") })')
  for (const id of ["tool/app/pages", "tool/app/panels", "tool/app/sections", "tool/app/widgets"]) {
    assert.ok(by.get(id)?.example.includes('title: "My title"'), id)
  }
  assert.ok(by.get("tool/app/menu")?.example.includes('run, input: {}'))
  assert.equal(by.get("tool/app/menu")?.example.includes("view:"), false)
  assert.deepEqual(by.get("acme/projects/create-task")?.allow, ["check", "wrap", "observe", "replace"])
  assert.deepEqual(by.get("tool/app/note")?.allow, ["after", "before"])
  assert.equal(JSON.stringify(by.get("tool/app/note")?.input).includes("long ".repeat(41)), false)

  for (const [index, { example }] of answer.described.entries()) await write(`example-${index}.ts`, `${example}\n`)
  await write("view.tsx", "export const mount = (): void => {}\n")
  for (const name of ["check", "wrap", "observe", "replace", "handle"]) await write(`${name}.ts`, STUB)
  const checked = await checkPlugin({ trustProject: true, folder })
  assert.deepEqual(codes(checked), [], JSON.stringify(checked))

  const found = await describePackages({ trustProject: true, folder, find: "ENTRY", kind: "place" })
  assert.deepEqual(found.described.map(({ id }) => id), ["bob/history/entry-panels"])
  const named = await describePackages({ trustProject: true, folder, packages: ["tool-contract"], kind: "component" })
  assert.deepEqual(named.described.map(({ id }) => id), ["tool/chart"])

  const printed = await run([cli, "describe", "--trust-project", "@notes/app-contract", "--folder", folder, "--json"], folder)
  const parsed = JSON.parse(printed) as DescribeAnswer
  assert.deepEqual(parsed, await describePackages({ trustProject: true, folder, packages: ["@notes/app-contract"] }))
})

const effectful = (code: string) => [
  ["package.json", JSON.stringify({ name: "loud", version: "1.0.0", type: "module", exports: "./index.js",
    peerDependencies: { "@extension-foundation/core": "*" } })],
  ["index.js", `${code}\nexport const nothing = 1\n`],
] as const

for (const [what, code] of [
  ["writes a file", "import { writeFileSync } from \"node:fs\"\nwriteFileSync(\"written\", \"\")"],
  ["opens a connection", "void fetch(\"http://127.0.0.1:1/\")"],
] as const) {
  test(`a package that ${what} at import is refused`, async () => {
    const { folder } = await plugin()
    await addPackage(folder, "loud", effectful(code))
    const answer = await describePackages({ trustProject: true, folder })
    assert.deepEqual(codes(answer), ["effect-at-import"], JSON.stringify(answer))
    assert.equal(answer.problems[0]?.at, "loud")
    assert.deepEqual(answer.described, [])
  })
}

test("a report that a package has forged is refused", async () => {
  const { folder } = await plugin()
  const operation = { id: "a/b.c", kind: "operation", input: {}, output: {}, path: ["x"], allow: ["handle"] }
  for (const entry of [
    { ...operation, allow: ["handle(); evil"] }, { ...operation, allow: ["before"] },
    { ...operation, output: undefined }, { ...operation, extra: true },
    { id: "a/b.c", kind: "component", input: {}, path: ["x"] },
  ]) {
    const forged = JSON.stringify({ effects: [], problems: [], cut: false, found: [entry] })
    await addPackage(folder, "loud", effectful(`JSON.stringify = () => ${JSON.stringify(forged)}`))
    const answer = await describePackages({ trustProject: true, folder, kind: "operation" })
    assert.deepEqual(codes(answer), ["bad-report"], JSON.stringify(answer))
    assert.equal(answer.problems[0]?.at, "loud")
    assert.deepEqual(answer.described, [])
  }
  const place = { id: "a/b/pages", kind: "place", input: {}, path: ["pages"], placeKind: "page" }
  for (const [fields, accepted] of [
    [["title", "path"], true],
    [["title", "path", "unrecognized"], false],
  ] as const) {
    const forged = JSON.stringify({ effects: [], problems: [], cut: false, found: [{ ...place, fields }] })
    await addPackage(folder, "loud", effectful(`JSON.stringify = () => ${JSON.stringify(forged)}`))
    const answer = await describePackages({ trustProject: true, folder, packages: ["loud"], kind: "place" })
    if (accepted) {
      assert.equal(answer.ok, true, JSON.stringify(answer))
      assert.deepEqual(codes(answer), [])
      assert.deepEqual(answer.described.map(({ id, kind, fields: found }) => [id, kind, found]),
        [["a/b/pages", "place", ["title", "path"]]])
    } else {
      assert.deepEqual(codes(answer), ["bad-report"], JSON.stringify(answer))
      assert.equal(answer.problems[0]?.at, "loud")
      assert.deepEqual(answer.described, [])
    }
  }
})

test("a long list is cut below 256 KB", async () => {
  const { folder } = await plugin()
  await addSourcePackage(folder, "many-contract", `import { defineCapability } from "@extension-foundation/core"
import { Type } from "typebox"
const shape = { input: Type.Object({ id: Type.String() }), output: Type.String(), effect: "read" as const }
export const all: Record<string, unknown> = Object.fromEntries(Array.from({ length: 2000 }, (_, index) =>
  [\`c\${index}\`, defineCapability(\`app/many.c\${index}\`, shape)]))
`)
  const answer = await describePackages({ trustProject: true, folder })
  assert.ok(answer.ok, JSON.stringify(answer.problems))
  assert.equal(answer.complete, false)
  assert.ok(Buffer.byteLength(JSON.stringify(answer)) <= 256 * 1024)
  assert.ok(answer.described.length > 100 && answer.described.length < 2000)
  const ids = answer.described.map(({ id }) => id)
  assert.deepEqual(ids, ids.toSorted())
})

test("a package that is not installed is named with the command that installs it", async () => {
  const { folder } = await plugin()
  const answer = await describePackages({ trustProject: true, folder, packages: ["absent-contract"] })
  assert.deepEqual(codes(answer), ["package-missing"])
  assert.match(answer.problems[0]?.fix ?? "", /npm install --save-dev absent-contract/u)
})
