/// <reference types="node" />
import assert from "node:assert/strict"
import test from "node:test"
import { Type } from "typebox"
import { defineCapability, defineObject, listed } from "../../../src/features/contract/index.ts"
import { describeCapability } from "../../../src/features/describe/index.ts"
import { sha256 } from "./support.ts"

const project = defineObject("app/project")
const send = defineCapability("app/issues.create", {
  input: Type.Object({ project: Type.String() }), output: Type.Object({ id: Type.String() }),
  effect: "send", object: project.from({ id: "project" }),
})

test("a described capability has what its definition declares, and only that", () => {
  const thing = defineObject("acme/thing")
  const full = defineCapability("acme/things.list", {
    input: Type.Object({ team: Type.String() }),
    output: listed(Type.Object({ id: Type.String(), at: Type.String() })),
    effect: "read",
    object: thing.from({ id: ["team"] }),
    returns: thing.from({ id: "id", revision: "at" }),
    only: { schema: Type.Object({ max: Type.Number() }), required: true },
    renamedFrom: ["acme/things.all"],
  })
  const described = describeCapability(full, sha256)
  assert.equal(described.id, "acme/things.list")
  assert.equal(described.listed, true)
  assert.deepEqual(described.object, { type: "acme/thing", id: ["team"] })
  assert.deepEqual(described.returns, { type: "acme/thing", id: ["id"], revision: "at" })
  assert.equal(described.only?.required, true)
  assert.deepEqual(described.only?.schema["required"], ["max"])
  assert.deepEqual(described.renamedFrom, ["acme/things.all"])
  assert.ok(!("listed" in describeCapability(send, sha256)))
  // A schema of the same shape without the mark of `listed` is not a list.
  const lookalike = defineCapability("acme/things.other", {
    input: Type.Object({}),
    output: Type.Union([Type.Object({ complete: Type.Literal(true), items: Type.Array(Type.String()) })]),
    effect: "read",
  })
  assert.ok(!("listed" in describeCapability(lookalike, sha256)))
})

test("only a definition can be described", () => {
  assert.throws(() => describeCapability(send.on({ project: "projectId" }), sha256), TypeError)
})
