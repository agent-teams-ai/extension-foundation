/// <reference types="node" />
import assert from "node:assert/strict"
import test from "node:test"
import { Type } from "typebox"
import { defineCapability, defineObject, listed } from "../../../src/features/contract/index.ts"
import { describeCapability } from "../../../src/features/describe/index.ts"
import { issues, projects } from "../contract/chain/app.ts"
import { createTask, overviewTab, projectTabs } from "../contract/chain/projects/contract.ts"
import plugin from "../contract/chain/projects/plugin.ts"
import { inputFor, manifestOf, sha256 } from "./support.ts"

test("a described capability has the contract fingerprint of the manifest that needs it", () => {
  const manifest = manifestOf(inputFor(plugin, [projectTabs, overviewTab, createTask]))
  const need = manifest.needs.find(({ id }) => id === "acme/issues.create")
  const described = describeCapability(issues.create, sha256)
  assert.equal(described.contract, need?.contract)
  assert.equal(described.effect, "send")
  assert.deepEqual(described.object, { type: "acme/project", id: ["project"] })
  assert.ok(!("listed" in described) && !("only" in described) && !("returns" in described))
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
  assert.equal(describeCapability(projects.list, sha256).listed, true)
  assert.ok(!("listed" in describeCapability(projects.history, sha256)))
  // A schema of the same shape without the mark of `listed` is not a list.
  const lookalike = defineCapability("acme/things.other", {
    input: Type.Object({}),
    output: Type.Union([Type.Object({ complete: Type.Literal(true), items: Type.Array(Type.String()) })]),
    effect: "read",
  })
  assert.ok(!("listed" in describeCapability(lookalike, sha256)))
})

test("only a definition can be described", () => {
  assert.throws(() => describeCapability(issues.create.on({ project: "projectId" }), sha256), TypeError)
})
