import assert from "node:assert/strict"
import test from "node:test"
import type { Manifest } from "@extension-foundation/core"
import { Effect } from "effect"
import { createAreaState } from "../../../src/features/commands/application/records/area-state.ts"
import { settle } from "../../../src/features/commands/application/use-cases/settle.ts"
import type { Settling } from "../../../src/features/commands/application/use-cases/settle.ts"

const unused = () => Effect.die("unused")

const installed = (plugin: string, enabled = true) => ({
  key: { area: "team", plugin },
  revision: 1,
  version: "1.0.0",
  digest: plugin,
  source: "file:x",
  enabled,
  runsAs: { kind: "person", id: "alice" },
} as const)

const requiring = (...plugins: readonly string[]) =>
  ({ requires: plugins.map((plugin) => ({ plugin, range: "^1.0.0", optional: false })) }) as unknown as Manifest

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
      actions: {
        refresh: (_area, _active, _choices, given) => Effect.sync(() => (idle.push([...given].toSorted()), [])),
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
  await Effect.runPromise(settle(settling, createAreaState("team")))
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
      actions: { refresh: () => Effect.succeed([]), items: () => [], emit: unused },
      calls: { call: unused },
      relations: { build: unused },
      diagnostics: { list: unused, record: (_area, entry) => Effect.sync(() => void told.push(entry)) },
      names: { current: (manifests) => ({ manifests, rename: (id) => id }), check: () => found },
      summary: { of: () => new Map() },
      access: { setFlows: () => Effect.void },
    },
  }
  const state = createAreaState("team")
  await Effect.runPromise(settle(settling, state))
  await Effect.runPromise(settle(settling, state))
  assert.deepEqual(state.problems.get("x/a"), missing)
  assert.equal(told.length, 1)
  found = []
  await Effect.runPromise(settle(settling, state))
  assert.equal(state.problems.size, 0)
  assert.equal(told.length, 2)
})
