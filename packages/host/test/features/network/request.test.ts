import assert from "node:assert/strict"
import test from "node:test"
import { fileURLToPath } from "node:url"
import { createProcessExecutor } from "node-or-bun"
import { createNodeProcessAdapter } from "node-or-bun/node"

const file = (name: string): string => fileURLToPath(new URL(name, import.meta.url))

// Node reads NODE_EXTRA_CA_CERTS only at its start, so the scenarios run in a process of their own.
test("the network scenarios pass with the test certificate and a proxy in the environment", async () => {
  const inherited = Object.entries(process.env).filter((entry): entry is [string, string] =>
    entry[1] !== undefined && entry[0] !== "NODE_TEST_CONTEXT")
  const result = await createProcessExecutor(createNodeProcessAdapter()).run({
    command: process.execPath,
    args: ["--test", "--test-concurrency=1", file("./scenarios.ts")],
    cwd: file("."),
    environment: {
      ...Object.fromEntries(inherited),
      NODE_EXTRA_CA_CERTS: file("./cert/cert.pem"),
      NODE_USE_ENV_PROXY: "1",
      HTTP_PROXY: "http://127.0.0.1:1",
      HTTPS_PROXY: "http://127.0.0.1:1",
    },
    timeoutMs: 120_000,
    maxCaptureBytesTotal: 4 * 1024 * 1024,
  })
  assert.equal(result.exitCode, 0, `${result.stdout}\n${result.stderr}`)
})
