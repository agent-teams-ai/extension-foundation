import assert from "node:assert/strict"
import test from "node:test"
import { chosen, picking } from "../../../src/features/commands/domain/choices.ts"

test("choice lookup accepts prototype-like targets only as owned record entries", () => {
  const empty = { revision: 0, picked: {}, order: {} }
  assert.equal(chosen(empty, "__proto__"), undefined)
  const set = picking("__proto__", "plugin/choice")(empty)
  assert.equal(chosen(set, "__proto__"), "plugin/choice")
  assert.equal(chosen(picking("__proto__", undefined)(set), "__proto__"), undefined)
})
