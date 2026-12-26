import assert from "node:assert/strict"
import test from "node:test"
import { Effect, Exit } from "effect"
import { fixed, packageBytes, prepareFeature, Roots, withPackages } from "./support.ts"

test("the module offers a source of the application next to file and npm", async () => {
  const opened = await withPackages((packages) => packages.open("fixed:x", new AbortController().signal),
    [fixed(packageBytes())])
  assert.equal(opened.manifest.id, "acme/projects")
})

test("a source name used twice, also a built-in one, fails construction with a TypeError", async () => {
  const bytes = packageBytes()
  for (const sources of [[fixed(bytes), fixed(bytes)], [{ ...fixed(bytes), name: "file" }],
    [{ ...fixed(bytes), name: "npm" }]]) {
    const result = await prepareFeature(sources)
    assert.equal(result.status, "prepared")
    if (result.status === "prepared") {
      const exit = await Effect.runPromiseExit(Effect.provide(
        Effect.flatMap(Roots, () => Effect.void), result.prepared.layer(Roots)))
      assert.ok(Exit.isFailure(exit))
      assert.match(String(exit.cause), /TypeError/u)
    }
  }
})
