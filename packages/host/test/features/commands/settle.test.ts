import { installationOf } from "../../../src/features/installations/testing/installation.ts"
import assert from "node:assert/strict"
import test from "node:test"
import type { Manifest } from "@extension-foundation/core"
import { Effect } from "effect"
import { createAreaState } from "../../../src/features/commands/application/records/area-state.ts"
import { settle } from "../../../src/features/commands/application/use-cases/settle.ts"
import type { Settling } from "../../../src/features/commands/application/use-cases/settle.ts"

const unused = () => Effect.die("unused")

const installed = (plugin: string, enabled = true) => installationOf({
  key: { area: "team", plugin },
  revision: 1,
  version: "1.0.0",
  digest: plugin,
  source: "file:x",
  enabled,
  runsAs: { kind: "person", id: "alice" },
})

const requiring = (...plugins: readonly string[]) =>
  ({ requires: plugins.map((plugin) => ({ plugin, range: "^1.0.0", optional: false })) }) as unknown as Manifest

const manifestOf = (id: string, requires: Manifest["requires"] = []): Manifest => ({
  format: 1, id, version: "1.0.0", title: id, builtWith: "0.0.0", requires,
  contributes: [], needs: [], opens: { places: [], items: [], operations: [], events: [] },
  state: [], settings: [], environment: [], files: [],
})

const scenario = (items: readonly ReturnType<typeof installed>[], manifests: ReadonlyMap<string, Manifest>) => {
  const world = { items, fail: new Set<string>(), reads: [] as string[], starts: [] as string[], stops: [] as string[] }
  const state = createAreaState("team", () => "unused-review-id")
  const settling: Settling<null, null, never> = {
    newActivity: () => "activity",
    installations: {
      list: () => Effect.succeed({ items: world.items, broken: [] }),
      manifest: (_area, digest) => Effect.sync(() => {
        world.reads.push(digest)
        const found = manifests.get(digest)
        if (found === undefined) throw new Error("unexpected manifest")
        return found
      }),
      choices: () => Effect.succeed({ revision: 0, picked: {}, order: {} }),
      get: unused, create: unused, save: unused, remove: unused, saveChoices: unused,
    },
    neighbours: {
      running: {
        start: (item) => Effect.suspend(() => {
          world.starts.push(item.key.plugin)
          return world.fail.has(item.key.plugin) ? Effect.die("start failed") : Effect.void
        }),
        stop: (key) => Effect.sync(() => {
          world.stops.push(key.plugin)
          return { complete: true, settled: true, debts: [] }
        }),
      },
      portsOf: () => null,
      actions: { replacementEligible: () => false, close: Effect.succeed({ complete: true, settled: true, debts: [] }), prepare: () => ({ publish: Effect.succeed([]) }), resume: () => Effect.void,
        items: () => [], emit: unused },
      calls: { call: unused }, relations: { build: unused },
      diagnostics: { list: unused, record: () => Effect.void },
      names: { current: (given) => ({ manifests: given, rename: (id) => id }), check: () => [] },
      summary: { of: () => new Map() }, access: { setFlows: () => Effect.void },
    },
  }
  return { world, state, settling }
}

test("a successful pass selects once and loads each digest once without merging installations", async () => {
  let selections = 0
  const shared = { ...manifestOf("x/a"), get requires() { selections += 1; return [] } }
  const { world, state, settling } = scenario([
    { ...installed("x/a"), digest: "shared" }, { ...installed("x/b"), digest: "shared" },
  ], new Map([["shared", shared]]))
  const changed = await Effect.runPromise(settle(settling, state))
  assert.deepEqual(world.reads, ["shared"])
  assert.equal(selections, 2)
  assert.deepEqual(changed.started, ["x/a", "x/b"])
  assert.deepEqual([...state.running.keys()], ["x/a", "x/b"])
  assert.deepEqual((await Effect.runPromise(settle(settling, state))).started, [])
  assert.equal(selections, 4)
})

test("a failed replacement stops its existing dependant and leaves an unrelated plugin running", async () => {
  const a = manifestOf("x/a")
  const b = manifestOf("x/b", [{ plugin: "x/a", range: "^1.0.0", contributions: [], optional: false }])
  const { world, state, settling } = scenario([installed("x/a"), installed("x/b"), installed("x/c")],
    new Map([["x/a", a], ["next", a], ["x/b", b], ["x/c", manifestOf("x/c")]]))
  await Effect.runPromise(settle(settling, state))
  world.items = [{ ...installed("x/a"), digest: "next" }, installed("x/b"), installed("x/c")]
  world.fail.add("x/a")
  const changed = await Effect.runPromise(settle(settling, state))
  assert.deepEqual(changed.stopped, ["x/a", "x/b"])
  assert.deepEqual(changed.waiting, [
    { plugin: "x/a", because: { reason: "failed", plugin: "x/a" } },
    { plugin: "x/b", because: { reason: "failed", plugin: "x/a" } },
  ])
  assert.deepEqual([...state.running.keys()], ["x/c"])
  assert.equal(world.starts.filter((plugin) => plugin === "x/c").length, 1)
  await Effect.runPromise(settle(settling, state))
  assert.equal(world.starts.filter((plugin) => plugin === "x/a").length, 2)
  assert.equal(world.stops.includes("x/c"), false)
})

test("what is enabled and does not run is idle for `actions`", async () => {
  const idle: string[][] = []
  const settling: Settling<null, null, never> = {
    newActivity: () => "activity",
    installations: {
      list: () => Effect.succeed({
        items: [installed("x/a"), installed("x/b"), installed("x/d", false), installed("x/e")],
        broken: ["x/c"],
      }),
      manifest: (_area, digest) => Effect.succeed(digest === "x/b" ? requiring("x/a") : requiring()),
      choices: () => Effect.succeed({ revision: 0, picked: {}, order: {} }),
      get: unused,
      create: unused,
      save: unused,
      remove: unused,
      saveChoices: unused,
    },
    neighbours: {
      running: {
        start: (value) => (value.key.plugin === "x/a" ? Effect.die("broken") : Effect.void),
        stop: unused,
      },
      portsOf: () => null,
      actions: { replacementEligible: () => false, close: Effect.succeed({ complete: true, settled: true, debts: [] }),
        resume: () => Effect.void,
        prepare: (_area, _active, _choices, given) => ({ publish: Effect.sync(() => (idle.push([...given].toSorted()), [])) }),
        items: () => [],
        emit: unused,
      },
      calls: { call: unused },
      relations: { build: unused },
      diagnostics: { list: unused, record: () => Effect.void },
      names: { current: (manifests) => ({ manifests, rename: (id) => id }), check: () => [] },
      summary: { of: () => new Map() },
      access: { setFlows: () => Effect.void },
    },
  }
  await Effect.runPromise(settle(settling, createAreaState("team", () => "unused-review-id")))
  assert.deepEqual(idle, [["x/a", "x/b", "x/c"]])
})

test("the needs of the active plugins are checked at every settle, and a changed list is told once", async () => {
  const told: unknown[] = []
  const missing = [{ code: "need-without-object", at: "x/a/main", need: "app/x" }] as const
  let found: readonly (typeof missing)[number][] = missing
  const settling: Settling<null, null, never> = {
    newActivity: () => "activity",
    installations: {
      list: () => Effect.succeed({ items: [installed("x/a")], broken: [] }),
      manifest: () => Effect.succeed({ id: "x/a", requires: [] } as unknown as Manifest),
      choices: () => Effect.succeed({ revision: 0, picked: {}, order: {} }),
      get: unused, create: unused, save: unused, remove: unused, saveChoices: unused,
    },
    neighbours: {
      running: { start: () => Effect.void, stop: unused },
      portsOf: () => null,
      actions: { replacementEligible: () => false, close: Effect.succeed({ complete: true, settled: true, debts: [] }), prepare: () => ({ publish: Effect.succeed([]) }), resume: () => Effect.void, items: () => [], emit: unused },
      calls: { call: unused },
      relations: { build: unused },
      diagnostics: { list: unused, record: (_area, entry) => Effect.sync(() => void told.push(entry)) },
      names: { current: (manifests) => ({ manifests, rename: (id) => id }), check: () => found },
      summary: { of: () => new Map() },
      access: { setFlows: () => Effect.void },
    },
  }
  const state = createAreaState("team", () => "unused-review-id")
  await Effect.runPromise(settle(settling, state))
  await Effect.runPromise(settle(settling, state))
  assert.deepEqual(state.problems.get("x/a"), missing)
  assert.equal(told.length, 1)
  found = []
  await Effect.runPromise(settle(settling, state))
  assert.equal(state.problems.size, 0)
  assert.equal(told.length, 2)
})
