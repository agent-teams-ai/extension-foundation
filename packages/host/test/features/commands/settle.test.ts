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
      diagnostics: { list: unused },
    },
  }
  await Effect.runPromise(settle(settling, createAreaState("team")))
  assert.deepEqual(idle, [["x/a", "x/b", "x/c"]])
})
