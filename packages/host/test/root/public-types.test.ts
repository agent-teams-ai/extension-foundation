import assert from "node:assert/strict"
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { pathToFileURL } from "node:url"
import test from "node:test"

// An application compiles the root types without having Effect installed. Read from the built declarations,
// which is what it sees: the implementation behind them may use Effect.
const reachable = (file: URL, seen = new Set<string>()): Set<string> => {
  if (seen.has(file.href)) return seen
  seen.add(file.href)
  for (const match of readFileSync(file, "utf8").matchAll(/\bfrom\s+["']([^"']+)["']|\b(?:import|require)\s*\(\s*["']([^"']+)["']/g)) {
    const specifier = match[1] ?? match[2] ?? ""
    assert.doesNotMatch(specifier, /^(?:effect(?:\/|$)|@effect\/)/, file.pathname)
    if (specifier.startsWith(".")) reachable(new URL(specifier.replace(/\.(ts|js)$/, ".d.ts"), file), seen)
  }
  return seen
}

test("the public root reaches only the application types, none of which needs Effect", () => {
  const files = [...reachable(new URL("../../dist/index.d.ts", import.meta.url))].map((href) => href.split("/dist/")[1])
  assert.deepEqual(files.sort(), [
    "application-collection.d.ts",
    "features/access/contracts/capabilities.d.ts",
    "features/actions/collection.d.ts",
    "features/actions/contracts/items.d.ts",
    "features/actions/domain/application-collections.d.ts",
    "features/commands/contracts/connection.d.ts",
    "features/commands/contracts/host-error.d.ts",
    "features/commands/contracts/host.d.ts",
    "features/commands/contracts/operation.d.ts",
    "features/commands/contracts/version-choice.d.ts",
    "features/commands/contracts/view-data.d.ts",
    "features/connections/contracts/claim.d.ts",
    "features/connections/contracts/display.d.ts",
    "features/connections/contracts/messages.d.ts",
    "features/connections/domain/asset.d.ts",
    "features/connections/index.d.ts",
    "features/diagnostics/contracts/entry.d.ts",
    "features/grants/contracts/grant.d.ts",
    "features/history/contracts/lines.d.ts",
    "features/installations/contracts/object.d.ts",
    "features/installations/contracts/storage.d.ts",
    "features/installations/contracts/subject.d.ts",
    "features/names/contracts/names.d.ts",
    "features/packages/contracts/source.d.ts",
    "features/permission-summary/contracts/items.d.ts",
    "features/plugin-instance/adapters/verified-files.d.ts",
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
    "public-host.d.ts",
  ])
})

test("client and React built public declarations also exclude Effect", () => {
  reachable(new URL("../../dist/client/index.d.ts", import.meta.url))
  reachable(new URL("../../dist/react/index.d.ts", import.meta.url))
})

test("the declaration gate rejects transitive and inline Effect imports", () => {
  const directory = mkdtempSync(join(tmpdir(), "host-declaration-rejection-"))
  try {
    const root = pathToFileURL(join(directory, "index.d.ts"))
    writeFileSync(root, 'export type { Policy } from "./policy.js";\n')
    for (const text of ['import type { Effect } from "effect"; export type Policy = Effect.Effect<void>;\n',
      'export type Policy = import("effect/Effect").Effect<void>;\n']) {
      writeFileSync(join(directory, "policy.d.ts"), text)
      assert.throws(() => reachable(root), /policy\.d\.ts/)
    }
  } finally { rmSync(directory, { recursive: true, force: true }) }
})
