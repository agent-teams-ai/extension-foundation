import assert from "node:assert/strict"
import test from "node:test"
import { data, install, open } from "./host-support.ts"

test("area reports newer versions from the source without changing the installed plugin", async () => {
  const at = Date.now() - 86_400_000
  const given = { ...data(), versions: async (reference: string) => {
    if (reference === "mem:acme/a") {return [{ version: "1.1.0", reference: "mem:acme/a@1.1.0", at }]}
    throw new Error("source unavailable")
  } }
  const host = await open(given)
  try {
    const area = await host.area("notes")
    await install(area, "acme/a")
    await install(area, "bob/b")
    assert.deepEqual(await area.newerVersions(), {
      items: [{ plugin: "acme/a", version: "1.1.0", source: "mem:acme/a@1.1.0", at }],
      failed: ["bob/b"],
    })
    assert.deepEqual((await area.list()).map(({ plugin, version }) => [plugin, version]), [["acme/a", "1.0.0"], ["bob/b", "1.0.0"]])
  } finally {
    await host.close()
  }
})
