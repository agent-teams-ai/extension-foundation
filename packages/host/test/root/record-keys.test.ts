import assert from "node:assert/strict"
import test from "node:test"
import * as actions from "../../src/features/actions/domain/event-record.ts"
import * as grants from "../../src/features/grants/domain/record-key.ts"
import * as installations from "../../src/features/installations/domain/record-key.ts"
import * as questions from "../../src/features/questions/domain/record-key.ts"
import * as settings from "../../src/features/settings/domain/record-key.ts"

// Every feature keeps its own copy of the key format of the storage; this table holds them together.
const copies = { actions, grants, installations, questions, settings }

const keys: readonly (readonly [readonly string[], string])[] = [
  [["plain"], "plain/"],
  [["a/b"], "a%2Fb/"],
  [["a", "b"], "a/b/"],
  [["100%"], "100%25/"],
  [["a b"], "a%20b/"],
  [["\u00e9"], "%C3%A9/"],
  [["."], "./"],
  [[".."], "../"],
]

test("every copy of the record key writes the same keys", () => {
  for (const [name, { recordKey }] of Object.entries(copies)) {
    for (const [parts, key] of keys) {
      assert.equal(recordKey(...parts), key, `${name} ${parts.join("|")}`)
    }
    for (const bad of ["", "\ud800"]) {
      assert.throws(() => recordKey("a", bad), TypeError, name)
    }
  }
})

test("every copy of the prefix range leaves the neighbour keys outside", () => {
  for (const [name, { prefixRange, recordKey }] of Object.entries(copies)) {
    const { from, to } = prefixRange(recordKey("a"))
    assert.deepEqual([from, to], ["a/", "a0"], name)
    const inside = (key: string) => key >= from && key < to
    assert.ok(inside(recordKey("a", "b")), name)
    for (const neighbour of ["a-/", "a0/", "ab/"]) {
      assert.equal(inside(neighbour), false, `${name} ${neighbour}`)
    }
  }
})
