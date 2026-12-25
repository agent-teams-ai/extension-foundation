import assert from "node:assert/strict"
import test from "node:test"
import type { Manifest } from "@extension-foundation/core"
import { planActions } from "../../../src/features/actions/domain/participants.ts"
import type { PlanChoices } from "../../../src/features/actions/domain/participants.ts"
import { contribution, manifest, operation } from "./manifests.ts"

const op = "acme/app/save"
const tab = "acme/app/tab"
const place = "acme/app/tabs"

const owner = (extra: Parameters<typeof manifest>[1] = {}): Manifest =>
  manifest("acme/app", {
    operations: [operation(op, { allow: ["handle", "wrap", "observe", "replace"] })],
    items: [{ id: tab, place, allow: ["change", "replace"] }],
    ...extra,
    contributes: [
      contribution(tab, "add", place, { fields: { title: "Tab", icon: "a" } }),
      ...(extra.contributes ?? []),
    ],
  })

const other = (name: string, ...entries: readonly (readonly [string, Parameters<typeof contribution>[1], string])[]) =>
  manifest(`x/${name}`, {
    contributes: entries.map(([local, action, target]) => contribution(`x/${name}/${local}`, action, target)),
  })

const changes = (name: string, title: string) =>
  manifest(`x/${name}`, { contributes: [contribution(`x/${name}/c`, "change", tab, { fields: { title } })] })

const none: PlanChoices = { picked: {}, order: {} }
const plan = (manifests: readonly Manifest[], choices: PlanChoices = none) => planActions(manifests, choices)
const ids = (list: readonly { readonly id: string }[]) => list.map(({ id }) => id)

interface Row {
  readonly name: string
  readonly run: () => void
}

const rows: readonly Row[] = [
  {
    name: "an action outside `allow` does not participate and is a conflict of that one contribution",
    run: () => {
      const result = plan([owner(), other("a", ["gate", "check", op])])
      assert.deepEqual(result.operations.get(op)?.checks, [])
      assert.deepEqual(result.conflicts, [{ target: op, contributions: ["x/a/gate"] }])
    },
  },
  {
    name: "a foreign handle needs `allow: handle`",
    run: () => {
      const closed = manifest("acme/app", { operations: [operation(op, { allow: ["wrap"] })] })
      const result = plan([closed, other("a", ["h", "handle", op])])
      assert.equal(result.operations.get(op)?.handler, undefined)
      assert.deepEqual(result.conflicts, [{ target: op, contributions: ["x/a/h"] }])
    },
  },
  {
    name: "chosen order first, the rest by ID, unknown IDs skipped",
    run: () => {
      const manifests = [owner(), other("c", ["w", "wrap", op]), other("a", ["w", "wrap", op]), other("b", ["w", "wrap", op])]
      const result = plan(manifests, { picked: {}, order: { [op]: ["x/gone/w", "x/c/w"] } })
      assert.deepEqual(ids(result.operations.get(op)?.wraps ?? []), ["x/c/w", "x/a/w", "x/b/w"])
    },
  },
  {
    name: "two replacements without a choice are a conflict and the original stays",
    run: () => {
      const result = plan([owner(), other("a", ["r", "replace", op]), other("b", ["r", "replace", op])])
      assert.equal(result.operations.get(op)?.replacement, undefined)
      assert.deepEqual(result.conflicts, [{ target: op, contributions: ["x/a/r", "x/b/r"] }])
    },
  },
  {
    name: "one replacement without a choice is not used and is no conflict; chosen, it acts",
    run: () => {
      const manifests = [owner(), other("a", ["r", "replace", op])]
      assert.equal(plan(manifests).operations.get(op)?.replacement, undefined)
      assert.deepEqual(plan(manifests).conflicts, [])
      const chosen = plan(manifests, { picked: { [op]: "x/a/r" }, order: {} })
      assert.equal(chosen.operations.get(op)?.replacement?.id, "x/a/r")
    },
  },
  {
    name: "a choice of a vanished contribution has no effect",
    run: () => {
      const result = plan([owner(), other("a", ["r", "replace", op])], { picked: { [op]: "x/gone/r" }, order: {} })
      assert.equal(result.operations.get(op)?.replacement, undefined)
      assert.deepEqual(result.conflicts, [])
    },
  },
  {
    name: "the handle of the owner works over others",
    run: () => {
      const own = owner({ contributes: [contribution("acme/app/own", "handle", op)] })
      const result = plan([own, other("a", ["h", "handle", op])])
      assert.equal(result.operations.get(op)?.handler?.id, "acme/app/own")
      assert.deepEqual(result.conflicts, [])
    },
  },
  {
    name: "one foreign handler works, several need a choice, none is no conflict",
    run: () => {
      assert.equal(plan([owner(), other("a", ["h", "handle", op])]).operations.get(op)?.handler?.id, "x/a/h")
      const two = [owner(), other("a", ["h", "handle", op]), other("b", ["h", "handle", op])]
      assert.equal(plan(two).operations.get(op)?.handler, undefined)
      assert.deepEqual(plan(two).conflicts, [{ target: op, field: "handle", contributions: ["x/a/h", "x/b/h"] }])
      const chosen = plan(two, { picked: { [`${op}#handle`]: "x/b/h" }, order: {} })
      assert.equal(chosen.operations.get(op)?.handler?.id, "x/b/h")
      assert.equal(plan([owner()]).operations.get(op)?.handler, undefined)
      assert.deepEqual(plan([owner()]).conflicts, [])
    },
  },
  {
    name: "equal changes of a field agree, different ones keep the original until chosen",
    run: () => {
      const same = plan([owner(), changes("a", "Log"), changes("b", "Log")])
      assert.deepEqual(same.places.get(place)?.[0]?.fields, { title: "Log", icon: "a" })
      assert.deepEqual(same.conflicts, [])
      const different = [owner(), changes("a", "Log"), changes("b", "Journal")]
      assert.deepEqual(plan(different).places.get(place)?.[0]?.fields, { title: "Tab", icon: "a" })
      assert.deepEqual(plan(different).conflicts, [{ target: tab, field: "title", contributions: ["x/a/c", "x/b/c"] }])
      const chosen = plan(different, { picked: { [`${tab}#title`]: "x/b/c" }, order: {} })
      assert.equal(chosen.places.get(place)?.[0]?.fields["title"], "Journal")
    },
  },
  {
    name: "a placed item keeps the ID of its `add`; a chosen replacement draws it without fields of its own",
    run: () => {
      const manifests = [owner(), other("a", ["r", "replace", tab])]
      assert.deepEqual(plan(manifests).places.get(place), [
        { id: tab, contribution: tab, plugin: "acme/app", fields: { title: "Tab", icon: "a" } },
      ])
      assert.deepEqual(plan(manifests, { picked: { [tab]: "x/a/r" }, order: {} }).places.get(place), [
        { id: tab, contribution: "x/a/r", plugin: "x/a", fields: { title: "Tab", icon: "a" } },
      ])
    },
  },
]

for (const row of rows) {
  test(row.name, row.run)
}

test("the order in which plugins are installed changes nothing", () => {
  const manifests = [
    owner(),
    other("b", ["w", "wrap", op], ["r", "replace", op]),
    other("a", ["w", "wrap", op], ["r", "replace", op]),
  ]
  const [x, y, z] = manifests as [Manifest, Manifest, Manifest]
  const permutations = [[x, y, z], [x, z, y], [y, x, z], [y, z, x], [z, x, y], [z, y, x]]
  const results = permutations.map((installed) => plan(installed))
  for (const result of results) {
    assert.deepEqual(result, results[0])
  }
})
