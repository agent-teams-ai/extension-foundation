import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"

// An application compiles the root types without having Effect installed.
const reachable = (file: URL, seen = new Set<string>()): Set<string> => {
  if (seen.has(file.href)) return seen
  seen.add(file.href)
  for (const [, specifier = ""] of readFileSync(file, "utf8").matchAll(/from "([^"]+)"/g)) {
    assert.doesNotMatch(specifier, /^effect/, file.pathname)
    if (specifier.startsWith(".")) reachable(new URL(specifier, file), seen)
  }
  return seen
}

test("the public root reaches only the application types, none of which needs Effect", () => {
  const files = [...reachable(new URL("../../src/index.ts", import.meta.url))].map((href) => href.split("/src/")[1])
  assert.deepEqual(files.sort(), [
    "features/access/contracts/capabilities.ts",
    "features/installations/contracts/storage.ts",
    "features/installations/contracts/subject.ts",
    "features/packages/contracts/source.ts",
    "features/plugin-instance/contracts/files.ts",
    "index.ts",
  ])
})
