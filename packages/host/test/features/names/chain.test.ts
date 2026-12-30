/// <reference types="node" />
import assert from "node:assert/strict"
import { createHash } from "node:crypto"
import { readFileSync } from "node:fs"
import test from "node:test"
import { describeCapability, defineCapability, defineObject, manifestSchema } from "@extension-foundation/core"
import type { Manifest } from "@extension-foundation/core"
import { Type } from "typebox"
import { Value } from "typebox/value"
import { found, namesOf } from "./support.ts"

const isManifest = (value: unknown): value is Manifest => Value.Check(manifestSchema, value)
const chain = (name: string): Manifest => {
  const url = new URL(`../../../../core/test/features/manifest/${name}.manifest.json`, import.meta.url)
  const value: unknown = JSON.parse(readFileSync(url, "utf8"))
  if (!isManifest(value)) throw new Error(`${name} is not a manifest`)
  return value
}

const sha256 = (text: string): string => createHash("sha256").update(text).digest("hex")
// The capabilities of `fixtures/notes`, under the IDs that the chain manifests use.
const project = defineObject("app/project")
const capabilities = [
  describeCapability(defineCapability("acme/projects.read", {
    input: Type.Object({ id: Type.String() }), output: Type.Object({ name: Type.String() }), effect: "read",
    object: project.from({ id: "id" }),
  }), sha256),
  describeCapability(defineCapability("acme/issues.create", {
    input: Type.Object({ project: Type.String(), title: Type.String() }), output: Type.Object({ id: Type.String() }),
    effect: "send", object: project.from({ id: "project" }),
  }), sha256),
]

test("the copied capabilities have the contracts that the chain manifests need", () => {
  const needed = ["projects", "history", "rules"].flatMap((name) => chain(name).needs)
  for (const { id, contract } of capabilities) {
    const same = needed.filter((need) => need.id === id)
    assert.ok(same.length > 0, id)
    for (const need of same) assert.equal(need.contract, contract, id)
  }
})

test("the chain has no problem", async () => {
  const names = await namesOf(capabilities)
  const manifests = names.current(["projects", "history", "rules"].map(chain)).manifests
  for (const one of manifests) {
    assert.deepEqual(found(names.check("test", one, manifests.filter((other) => other !== one))), [], one.id)
  }
})
