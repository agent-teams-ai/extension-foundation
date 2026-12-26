import assert from "node:assert/strict"
import test from "node:test"
import { selectActive } from "../../../src/features/commands/domain/select-active.ts"
import type { Installed, Requirement } from "../../../src/features/commands/domain/select-active.ts"

const installed = (plugin: string, enabled = true, version = "1.0.0"): Installed => ({ plugin, enabled, version })
const needs = (plugin: string, range = "^1.0.0", optional = false): Requirement => ({ plugin, range, optional })
const chain: ReadonlyMap<string, readonly Requirement[]> = new Map([
  ["a/a", []], ["b/b", [needs("a/a")]], ["c/c", [needs("a/a"), needs("b/b")]],
])
const none = { broken: new Set<string>(), failed: new Set<string>() }

const inactive = (
  installations: readonly Installed[],
  requirements = chain,
  known: { readonly broken: ReadonlySet<string>; readonly failed: ReadonlySet<string> } = none,
) => Object.fromEntries(selectActive(installations, requirements, known).inactive)

test("everything runs, dependencies first, whatever the order of installation", () => {
  const given = [installed("c/c"), installed("b/b"), installed("a/a")]
  assert.deepEqual(selectActive(given, chain, none).active, ["a/a", "b/b", "c/c"])
})

test("a disabled dependency is the reason of everyone behind it", () => {
  const because = { reason: "disabled", plugin: "b/b" }
  assert.deepEqual(inactive([installed("a/a"), installed("b/b", false), installed("c/c")]), {
    "b/b": because, "c/c": because,
  })
})

const table: readonly (readonly [string, readonly Installed[], ReturnType<typeof inactive>])[] = [
  ["a missing dependency", [installed("b/b"), installed("c/c")], {
    "b/b": { reason: "missing", plugin: "a/a" }, "c/c": { reason: "missing", plugin: "a/a" },
  }],
  ["a version outside the range", [installed("a/a", true, "2.0.0"), installed("b/b")], {
    "b/b": { reason: "incompatible", plugin: "a/a" },
  }],
]
for (const [name, given, expected] of table) {
  test(name, () => {
    assert.deepEqual(inactive(given), expected)
  })
}

test("a failed and a broken plugin keep their dependants waiting by name", () => {
  const all = [installed("a/a"), installed("b/b"), installed("c/c")]
  assert.deepEqual(inactive(all, chain, { ...none, failed: new Set(["b/b"]) }), {
    "b/b": { reason: "failed", plugin: "b/b" }, "c/c": { reason: "failed", plugin: "b/b" },
  })
  assert.deepEqual(inactive([installed("b/b")], chain, { ...none, broken: new Set(["a/a"]) }), {
    "a/a": { reason: "broken", plugin: "a/a" }, "b/b": { reason: "broken", plugin: "a/a" },
  })
})

test("an optional dependency switches nothing off", () => {
  const optional = new Map([["b/b", [needs("a/a", "^1.0.0", true)]]])
  assert.deepEqual(selectActive([installed("b/b")], optional, none).active, ["b/b"])
})

test("a cycle of required dependencies is named by its smallest member", () => {
  const cycle = new Map([["a/a", [needs("b/b")]], ["b/b", [needs("a/a")]], ["c/c", [needs("b/b")]]])
  const because = { reason: "cycle", plugin: "a/a" }
  const all = [installed("c/c"), installed("b/b"), installed("a/a")]
  assert.deepEqual(inactive(all, cycle), { "a/a": because, "b/b": because, "c/c": because })
})
