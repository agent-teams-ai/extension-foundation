import assert from "node:assert/strict"
import test from "node:test"
import { planActions, replacementEligible } from "../../../src/features/actions/domain/participants.ts"
import type { ApplicationCollection } from "../../../src/features/actions/domain/application-collections.ts"
import { contribution, manifest, operation } from "./manifests.ts"

const id = "test/document/review"
const builtIn = { id: "test/document/builtin", run: async () => ({ text: "built-in" }) }
const point: ApplicationCollection = { area: "document", id, contract: "test", input: { type: "object" }, finding: { type: "object" },
  builtIn, order: ["test/slow/review", builtIn.id, "test/fast/review"] }
const choices = { picked: {}, order: {} }
const author = (name: string) => ({ ...manifest(`test/${name}`, { contributes: [contribution(`test/${name}/review`, "collect", id)] }), needs: [{ id, contract: point.contract }] })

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
  const plan = planActions([intruder], choices, [point])
  assert.equal(plan.operations.get(id)?.application, point)
  assert.ok(plan.conflicts.some((conflict) => conflict.contributions.includes("test/intruder")))
})

test("refresh refuses persisted missing or changed target contracts before dispatch", () => {
  const changed = { ...author("slow"), needs: [{ id, contract: "other" }] }
  const missing = { ...author("fast"), needs: [] }
  const plan = planActions([changed, missing, author("valid")], choices, [point])
  assert.deepEqual(plan.operations.get(id)?.collects.map((entry) => entry.id), ["test/valid/review"])
  assert.deepEqual(plan.conflicts.map((entry) => entry.contributions[0]).toSorted(), ["test/fast/review", "test/slow/review"])
})

test("a persisted add cannot reuse the built-in identity in a place", () => {
  const intruder = manifest("test/document", { contributes: [contribution(builtIn.id, "add", "test/elsewhere/tabs")] })
  const plan = planActions([intruder], choices, [point])
  assert.equal(plan.places.has("test/elsewhere/tabs"), false)
  assert.ok(plan.conflicts.some((entry) => entry.contributions.includes(builtIn.id)))
  assert.equal(plan.operations.get(id)?.application, point)
})


test("replacement eligibility uses the same filtered persisted entries as the published plan", () => {
  const target = "acme/owner/operation"
  const owner = manifest("acme/owner", { operations: [operation(target, { allow: ["replace"] })] })
  const collision = manifest("test/document", { contributes: [contribution(builtIn.id, "replace", target)] })
  const good = manifest("test/valid", { contributes: [contribution("test/valid/replace", "replace", target)] })
  const plugins = [owner, collision, good]
  assert.equal(replacementEligible(plugins, target, builtIn.id, [point]), false)
  assert.equal(replacementEligible(plugins, target, "test/valid/replace", [point]), true)
  const plan = planActions(plugins, { picked: { [target]: "test/valid/replace" }, order: {} }, [point])
  assert.equal(plan.operations.get(target)?.replacement?.id, "test/valid/replace")
  const blockedTarget = manifest("test/document", { contributes: [contribution(builtIn.id, "add", "test/elsewhere/tabs")] })
  const orphan = manifest("test/valid", { contributes: [contribution("test/valid/replace", "replace", builtIn.id)] })
  assert.equal(replacementEligible([blockedTarget, orphan], builtIn.id, "test/valid/replace", [point]), false)
})
