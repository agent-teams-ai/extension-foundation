import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"

// An application compiles the root types without having Effect installed. Read from the built declarations,
// which is what it sees: the implementation behind them may use Effect.
const reachable = (file: URL, seen = new Set<string>()): Set<string> => {
  if (seen.has(file.href)) return seen
  seen.add(file.href)
  for (const [, specifier = ""] of readFileSync(file, "utf8").matchAll(/from "([^"]+)"/g)) {
    assert.doesNotMatch(specifier, /^effect/, file.pathname)
    if (specifier.startsWith(".")) reachable(new URL(specifier.replace(/\.(ts|js)$/, ".d.ts"), file), seen)
  }
  return seen
}

test("the public root reaches only the application types, none of which needs Effect", () => {
  const files = [...reachable(new URL("../../dist/index.d.ts", import.meta.url))].map((href) => href.split("/dist/")[1])
  assert.deepEqual(files.sort(), [
    "features/access/contracts/capabilities.d.ts",
    "features/actions/contracts/items.d.ts",
    "features/commands/contracts/host-error.d.ts",
    "features/commands/contracts/host.d.ts",
    "features/diagnostics/contracts/entry.d.ts",
    "features/grants/contracts/grant.d.ts",
    "features/history/contracts/lines.d.ts",
    "features/installations/contracts/object.d.ts",
    "features/installations/contracts/storage.d.ts",
    "features/installations/contracts/subject.d.ts",
    "features/names/contracts/names.d.ts",
    "features/packages/contracts/source.d.ts",
    "features/permission-summary/contracts/items.d.ts",
    "features/plugin-instance/contracts/files.d.ts",
    "features/questions/contracts/question.d.ts",
    "features/relation-graph/contracts/relations.d.ts",
    "features/rights/adapters/one-owner.d.ts",
    "features/rights/contracts/rights.d.ts",
    "features/running/contracts/report.d.ts",
    "features/settings/contracts/review.d.ts",
    "features/settings/contracts/secrets.d.ts",
    "index.d.ts",
    "open-host.d.ts",
  ])
})
