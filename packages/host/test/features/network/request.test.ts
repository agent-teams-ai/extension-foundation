import assert from "node:assert/strict"
import test from "node:test"
import { spawn } from "node:child_process"
import { once } from "node:events"
import { fileURLToPath } from "node:url"

const file = (name: string): string => fileURLToPath(new URL(name, import.meta.url))

// Node reads NODE_EXTRA_CA_CERTS only at its start, so the scenarios run in a process of their own.
test("the network scenarios pass with the test certificate and a proxy in the environment", async () => {
  const inherited = Object.entries(process.env).filter((entry): entry is [string, string] =>
    entry[1] !== undefined && entry[0] !== "NODE_TEST_CONTEXT")
  const child = spawn(process.execPath, ["--test", "--test-concurrency=1", file("./scenarios.ts")], {
    cwd: file("."),
    env: {
      ...Object.fromEntries(inherited),
      NODE_EXTRA_CA_CERTS: file("./cert/cert.pem"),
      NODE_USE_ENV_PROXY: "1",
      HTTP_PROXY: "http://127.0.0.1:1",
      HTTPS_PROXY: "http://127.0.0.1:1",
    },
    stdio: ["ignore", "pipe", "pipe"],
    timeout: 120_000,
  })
  let output = ""
  for (const stream of [child.stdout, child.stderr]) {
    stream.setEncoding("utf8").on("data", (text: string) => { output += text })
  }
  const [code] = await once(child, "close")
  assert.equal(code, 0, output)
})
