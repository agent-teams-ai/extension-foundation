import assert from "node:assert/strict"
import test from "node:test"
import { reactRange } from "../../../src/features/views/react-range.ts"

test("a range with a lower bound holds up to the next major", () => {
  for (const declared of ["^19.3.1", "19.3.1", "~19.3.1"]) assert.equal(reactRange(declared), ">=19.3.1 <20")
})

test("a declaration without a lower bound is refused", () => {
  for (const declared of ["*", "latest", "workspace:*", "catalog:", "<20", "", undefined]) {
    assert.throws(() => reactRange(declared), /react/)
  }
})

test("React before 19 is refused: the generated `mount` needs it", () => {
  for (const declared of ["^18.3.1", "17.0.2", "~0.14.0"]) assert.throws(() => reactRange(declared), /19/)
})
