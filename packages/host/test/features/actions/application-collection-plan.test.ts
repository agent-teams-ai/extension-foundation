import assert from "node:assert/strict"
import test from "node:test"
import { planActions } from "../../../src/features/actions/domain/participants.ts"
import type { ApplicationCollection } from "../../../src/features/actions/contracts/application-collections.ts"
import { contribution, manifest, operation } from "./manifests.ts"

const id = "test/document/review"
const builtIn = { id: "test/document/builtin", run: async () => ({ text: "built-in" }) }
const point: ApplicationCollection = { area: "document", id, contract: "test", input: { type: "object" }, finding: { type: "object" },
  builtIn, order: ["test/slow/review", builtIn.id, "test/fast/review"] }
const choices = { picked: {}, order: {} }
const author = (name: string) => manifest(`test/${name}`, { contributes: [contribution(`test/${name}/review`, "collect", id)] })

test("application owns its collection and the ordered built-in without installed reviewers", () => {
  const empty = planActions([], choices, [point]).operations.get(id)
  assert.ok(empty)
  assert.equal(empty.application?.builtIn, builtIn)
  assert.deepEqual(empty.reviewOrder, [builtIn.id])
  const both = planActions([author("fast"), author("slow")], choices, [point]).operations.get(id)
  assert.deepEqual(both?.reviewOrder, ["test/slow/review", builtIn.id, "test/fast/review"])
  assert.deepEqual(both?.collects.map((entry) => entry.id), ["test/slow/review", "test/fast/review"])
  const disabled = planActions([], choices, [point]).operations.get(id)
  assert.deepEqual(disabled?.reviewOrder, [builtIn.id])
})

test("an installed declaration cannot replace the application owner", () => {
  const intruder = manifest("test/intruder", { operations: [operation(id, { allow: ["collect"], readOnly: true })] })
  assert.throws(() => planActions([intruder], choices, [point]), (error: unknown) =>
    typeof error === "object" && error !== null && "code" in error && error.code === "actions.application-owner-conflict")
  assert.ok(planActions([], choices, [point]).operations.has(id))
})
