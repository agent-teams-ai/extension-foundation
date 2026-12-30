import assert from "node:assert/strict"
import test from "node:test"
import { origin, refused } from "./support.ts"
import { runRequest } from "../../../src/features/network/application/use-cases/request.ts"
import type { ReadSecret } from "../../../src/features/network/application/ports/request.ts"

test("a plugin secret without a captured installation refuses before lookup or transport", async () => {
  const { installationId: _captured, ...unbound } = origin({ limits: [{ to: ["https://api.example.com"] }] })
  let lookups = 0
  let sends = 0
  const secret: ReadSecret = async () => { lookups += 1; return { value: "fresh", sendTo: ["https://api.example.com"] } }
  await refused(runRequest({ allow: [], secret, send: async () => {
    sends += 1
    return { ok: true, status: 200, headers: {}, body: new Uint8Array() }
  } }, { url: "https://api.example.com", headers: { authorization: { secret: { secret: true, name: "token" } } } }, unbound), "secret")
  assert.deepEqual([lookups, sends], [0, 0])
  if (false) {
    // @ts-expect-error A secret reader never accepts only the current plugin key.
    await secret({ area: "area", plugin: "acme/sender" }, unbound.subject, "token", unbound.signal)
  }
})
