import assert from "node:assert/strict"
import test from "node:test"
import type { Manifest, ManifestContribution, ManifestOperation, NeedUse } from "@extension-foundation/core"
import { Effect } from "effect"
import type { AccessFacts, TargetFacts } from "../../../src/features/access/contracts/access.ts"
import { contribution, manifest, operation } from "./manifests.ts"
import { active, withActions, world } from "./support.ts"
import type { World } from "./support.ts"

const none = { revision: 1, picked: {}, order: {} }
const create = "acme/projects/create-task"
const issues = { id: "acme/issues.create", on: { project: "projectId" } } as const
const read = { id: "acme/projects.read" } as const
const capability = (id: string, effect: "read" | "change" | "send", importance?: "ordinary" | "important") =>
  ({ id, effect, input: {}, output: {}, contract: "c", ...(importance === undefined ? {} : { importance }) })

const known = (): World => {
  const state = world()
  state.capabilities.push(
    capability("acme/issues.create", "send", "ordinary"),
    capability("acme/projects.read", "read", "ordinary"),
    capability("acme/money.pay", "send", "important"),
    capability("acme/files.remove", "change"),
  )
  state.events.push({ id: "notes/note-saved", data: {} })
  return state
}

const caller = (plugin: string, name: string) => ({ plugin, version: "1.0.0", contribution: `${plugin}/${name}` })

const projects = (extra: Partial<ManifestOperation> = {}, contributes: readonly ManifestContribution[] = []) =>
  manifest("acme/projects", {
    operations: [operation(create, { object: ["projectId"], uses: [issues], ...extra })],
    contributes: [
      contribution("acme/projects/main", "handle", create),
      contribution("acme/projects/overview", "add", "acme/projects/tabs", { uses: [read] }),
      ...contributes,
    ],
  })

const history: Manifest = {
  ...manifest("bob/history", {
    contributes: [contribution("bob/history/record", "observe", create)],
    events: [{ id: "bob/history/saved", exportName: "saved", data: {}, object: { type: "acme/project", id: ["projectId"] } }],
  }),
  state: [
    { id: "bob/history/entries", value: {}, initial: null, keep: "always", for: "object", allow: ["read"], exportName: "entries", object: { type: "acme/project", id: ["projectId"] } },
    { id: "bob/history/private", value: {}, initial: null, keep: "always", for: "person", allow: [] },
  ],
}

const rules = manifest("carol/rules", {
  contributes: [
    contribution("carol/rules/title", "check", create),
    contribution("carol/rules/prefix", "wrap", create, { uses: [read] }),
  ],
})

const factsOf = (...manifests: readonly Manifest[]) => chosenFactsOf({}, ...manifests)

const chosenFactsOf = async (picked: Record<string, string>, ...manifests: readonly Manifest[]): Promise<AccessFacts> => {
  const state = known()
  await withActions(state, (actions) => actions.refresh("team", active(...manifests), { ...none, picked }, new Set()).pipe(Effect.asVoid))
  assert.deepEqual(state.refreshed.map(({ area }) => area), ["team"])
  const { installations = [], targets = [], contributions = [] } = state.refreshed[0]?.facts ?? {}
  return {
    installations,
    targets: targets.toSorted((left, right) => (left.id < right.id ? -1 : 1)),
    contributions: contributions.toSorted((left, right) => (left.caller.contribution < right.caller.contribution ? -1 : 1)),
  }
}

const target = (facts: AccessFacts, id: string): TargetFacts | undefined => facts.targets.find((known) => known.id === id)

test("facts of the chain", async () => {
  const facts = await factsOf(projects(), history, rules)
  const plain = { effect: "read", importance: "ordinary", needs: [] } as const
  assert.deepEqual(facts.targets, [
    {
      id: create, kind: "operation", plugin: "acme/projects", effect: "send", importance: "ordinary",
      input: operation(create).input,
      object: { type: create, id: ["projectId"] },
      needs: [{ caller: caller("acme/projects", "main"), use: issues }],
    },
    { id: "bob/history/entries", kind: "state", plugin: "bob/history", ...plain, object: { type: "acme/project", id: ["projectId"] } },
    { id: "bob/history/saved", kind: "event", plugin: "bob/history", ...plain, object: { type: "acme/project", id: ["projectId"] } },
    { id: "notes/note-saved", kind: "event", ...plain },
  ])
  const entry = (plugin: string, name: string, action: string, to: string, uses: readonly NeedUse[]) =>
    ({ caller: caller(plugin, name), action, target: to, uses, needs: [] })
  assert.deepEqual(facts.contributions, [
    entry("acme/projects", "main", "handle", create, [issues]),
    entry("acme/projects", "overview", "add", "acme/projects/tabs", [read]),
    entry("bob/history", "record", "observe", create, []),
    entry("carol/rules", "prefix", "wrap", create, [read]),
    entry("carol/rules", "title", "check", create, []),
  ])
})

test("a chosen replacement answers with its own uses", async () => {
  const pay = { id: "acme/money.pay" }
  const other = manifest("x/alt", { contributes: [contribution("x/alt/p", "replace", create, { uses: [pay] })] })
  const facts = await chosenFactsOf({ [create]: "x/alt/p" }, projects(), other)
  assert.deepEqual(target(facts, create)?.needs, [{ caller: caller("x/alt", "p"), use: pay }])
  assert.equal(target(facts, create)?.importance, "important")
})

const nested = (name: string, uses: readonly NeedUse[], extra: Partial<ManifestOperation> = {}) =>
  manifest(`x/${name}`, {
    operations: [operation(`x/${name}/op`, { uses, ...extra })],
    contributes: [contribution(`x/${name}/h`, "handle", `x/${name}/op`)],
  })

test("importance comes from inner operations, from `raise` and from what nobody described", async () => {
  const facts = await factsOf(
    nested("a", [{ id: "x/b/op" }]),
    nested("b", [{ id: "x/c/op" }]),
    nested("c", [{ id: "acme/money.pay" }]),
    nested("d", [], { raise: { importance: "important" } }),
    nested("e", [{ id: "acme/unknown.thing" }]),
    nested("f", [{ id: "acme/files.remove" }]),
    nested("g", [{ id: "host/settings" }], { object: "none", readOnly: true }),
  )
  const of = (name: string) => {
    const found = target(facts, `x/${name}/op`)
    return [found?.effect, found?.importance, found?.object]
  }
  assert.deepEqual(of("a"), ["send", "important", undefined])
  assert.deepEqual(of("d"), ["change", "important", undefined])
  assert.deepEqual(of("e"), ["run", "important", undefined])
  // A capability that says nothing about its importance is important.
  assert.deepEqual(of("f"), ["change", "important", undefined])
  assert.deepEqual(of("g"), ["read", "ordinary", undefined])
})

test("a cycle of operations ends", async () => {
  const facts = await factsOf(
    nested("a", [{ id: "x/b/op" }]),
    nested("b", [{ id: "x/a/op" }, { id: "acme/money.pay" }]),
  )
  assert.deepEqual(facts.targets.filter(({ kind }) => kind === "operation").map(({ id, importance }) => [id, importance]), [
    ["x/a/op", "important"], ["x/b/op", "important"],
  ])
})

test("a read-only operation is marked, and its effect is that of whoever answers it", async () => {
  const facts = await factsOf(
    nested("a", [{ id: "acme/issues.create" }], { readOnly: true }),
    nested("b", [{ id: "host/notify" }], { readOnly: true }),
    nested("c", [{ id: "acme/projects.read" }], { readOnly: true }),
    nested("d", []),
  )
  const of = (name: string) => {
    const found = target(facts, `x/${name}/op`)
    return [found?.readOnly, found?.effect]
  }
  assert.deepEqual(of("a"), [true, "send"])
  assert.deepEqual(of("b"), [true, "run"])
  assert.deepEqual(of("c"), [true, "read"])
  assert.deepEqual(of("d"), [undefined, "change"])
})

test("the settings of a plugin are no need of an operation", async () => {
  const facts = await factsOf(nested("a", [{ id: "host/settings" }, { id: "acme/projects.read" }]))
  assert.deepEqual(target(facts, "x/a/op")?.needs.map(({ use }) => use.id), ["acme/projects.read"])
  // The contribution still declares them: they build its `ctx`.
  assert.deepEqual(facts.contributions[0]?.uses.map(({ id }) => id), ["host/settings", "acme/projects.read"])
})

test("a sending wrapper does not raise the effect of a read-only operation", async () => {
  const reading = nested("a", [{ id: "acme/projects.read" }], { readOnly: true })
  const wrapper = manifest("y/w", {
    contributes: [contribution("y/w/send", "wrap", "x/a/op", { uses: [{ id: "acme/issues.create" }] })],
  })
  assert.equal(target(await factsOf(reading, wrapper), "x/a/op")?.effect, "read")
})
