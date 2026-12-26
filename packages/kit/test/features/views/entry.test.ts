import assert from "node:assert/strict"
import test from "node:test"
import { viewKind } from "../../../src/features/views/entry.ts"

test("a default export is a component, `mount` draws by itself", () => {
  assert.equal(viewKind(["default", "helper"], "view.tsx"), "component")
  assert.equal(viewKind(["mount"], "view.ts"), "mount")
})

test("both forms or none are refused and the file is named", () => {
  assert.throws(() => viewKind(["default", "mount"], "views/both.tsx"), /views\/both\.tsx/)
  assert.throws(() => viewKind(["helper"], "views/none.tsx"), /views\/none\.tsx/)
})
