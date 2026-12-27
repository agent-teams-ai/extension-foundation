import assert from "node:assert/strict"
import { writeFile } from "node:fs/promises"
import { join } from "node:path"
import test from "node:test"
import { trialContracts } from "../../../src/features/trial/contracts.ts"
import { temporary } from "../contracts/support.ts"

test("a quiet empty contract inventory passes the real H1 process-result decoder", async () => {
  const folder = await temporary()
  await writeFile(join(folder, "package.json"), JSON.stringify({ name: "empty-trial", type: "module", version: "1.0.0" }))
  const result = await trialContracts(folder, { trustProject: true })
  assert.ok("contracts" in result, JSON.stringify(result))
  assert.deepEqual(result.contracts, { capabilities: [], events: [] })
})
