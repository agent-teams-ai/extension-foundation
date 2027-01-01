/// <reference types="node" />
import assert from "node:assert/strict"
import { createHash } from "node:crypto"
import test from "node:test"
import {
  defineCapability, defineNeeds, defineObject, defineOperation, definePlugin, definePoint, describeCapability,
  describePlugin, tab,
} from "@extension-foundation/core"
import type { DescribeInput } from "@extension-foundation/core"
import { Type } from "typebox"
import { contribution, found, manifest, namesOf, operation, schema } from "./support.ts"

const sha256 = (text: string): string => createHash("sha256").update(text).digest("hex")
const empty = Type.Object({})
const output = Type.Null()
const load = () => Promise.resolve({ run: async () => null })
const view = () => Promise.resolve({ default: () => null })
const note = defineObject("app/note").from({ id: "id" })
const readNote = defineCapability("app/notes.read", { input: Type.Object({ id: Type.String() }), output, effect: "read", object: note })
const request = defineCapability("app/net.request", {
  input: empty, output, effect: "send", only: { schema: Type.Object({ to: Type.Array(Type.String()) }), required: true },
})
const open = defineOperation("a/b/open", { input: Type.Object({ id: Type.String() }), output, allow: ["replace"] })
const theirs = defineOperation("c/d/save", { input: Type.Object({ id: Type.String() }), output, object: "id" })
const place = definePoint("a/b/tabs", { kind: tab, input: empty })

const described = (contributes: DescribeInput["plugin"]["contributes"], definitions: readonly unknown[]) => {
  const result = describePlugin({
    plugin: definePlugin({ id: "a/b", contributes }),
    definitions: definitions.map((definition, index) => [`d${index}`, definition]),
    identity: { version: "1.0.0", title: "Test", builtWith: "0.2.0" },
    fileOf: () => "logic/main.js", viewOf: () => ({ web: "views/page.web.js", html: false }),
    installed: [{ plugin: "c/d", version: "1.0.0" }], environment: [], files: [], sha256,
  })
  return result.ok ? [] : result.problems.map(({ code, at }) => [code, at])
}

const opens = (uses: readonly { readonly id: string }[]) =>
  manifest("a/b", { opens: { operations: [operation("a/b/open", { uses, input: schema() })] } })
const theirSave = manifest("c/d", { opens: { operations: [operation("c/d/save", { object: ["id"], input: schema("id") })] } })
const answering = manifest("a/b", {
  contributes: [contribution("a/b/main", "a/b/open", [{ id: "app/notes.read" }], "handle")],
  opens: { operations: [operation("a/b/open", { input: schema("id"), allow: ["replace"] })] },
})

test("the wrong examples of the builder get the same decision from the manifest", async () => {
  const names = await namesOf([describeCapability(readNote, sha256), describeCapability(request, sha256)])
  const same = (wrong: ReturnType<typeof described>, given: ReturnType<typeof manifest>, active: readonly ReturnType<typeof manifest>[] = []) => {
    assert.ok(wrong.length > 0)
    assert.deepEqual(found(names.check("test", given, active)).map(([code, at]) => [code, at]), wrong)
  }
  // @ts-expect-error the types ask for `.on(...)` as well
  const inner = defineOperation("a/b/open", { input: empty, output, uses: [readNote] })
  same(described([], [inner]), opens([{ id: "app/notes.read" }]))
  // @ts-expect-error the types ask for `.on(...)` as well
  const outer = defineOperation("a/b/open", { input: empty, output, uses: [theirs] })
  same(described([], [outer]), opens([{ id: "c/d/save" }]), [theirSave])
  same(described([open.handle("main", { uses: defineNeeds(readNote), run: load })], [open]), answering)
  // @ts-expect-error `only` is required
  const needs = defineNeeds(request.with({ why: "Load the list" }))
  same(
    described([place.add("page", { title: "Page", uses: needs, view })], [place]),
    manifest("a/b", { contributes: [contribution("a/b/page", "a/b/tabs", [{ id: "app/net.request" }])] }),
  )
})
