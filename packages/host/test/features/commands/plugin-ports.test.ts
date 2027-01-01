import assert from "node:assert/strict"
import test from "node:test"
import { Effect } from "effect"
import type { Calls } from "../../../src/features/calls/contracts/calls.ts"
import { pluginPorts } from "../../../src/features/commands/composition/plugin-ports.ts"
import type { GuardedStates } from "../../../src/features/guarded-states/contracts/guarded-states.ts"
import type { PluginSettings } from "../../../src/features/settings/contracts/settings.ts"
import { testLifetime } from "../plugin-instance/support.ts"

const caller = { plugin: "bob/b", version: "1.0.0", contribution: "bob/b/main" }
const cause = { activity: "a", root: "a", depth: 0, deadline: 1, subject: { kind: "person", id: "ann" } } as const

test("a call and a foreign read go to the current name, in the area of the ports", async () => {
  const seen: unknown[] = []
  const lifetime = testLifetime()
  const installationId = "test-installation"
  const callNested: Calls["callNested"] = (request, proof) => Effect.sync(() => {
    assert.equal(proof, lifetime)
    assert.equal(request.installationId, installationId)
    assert.equal(request.cause, cause)
    seen.push([request.area, request.target])
    return "called"
  })
  const calls = { callNested } as unknown as Calls
  const states = {
    readForeign: (area: string, _caller: unknown, wanted: { readonly state: string }) =>
      Effect.sync(() => (seen.push([area, wanted.state]), "stored")),
  } as unknown as GuardedStates
  const rename = (id: string) => (id.endsWith("/old") ? "acme/a/new" : id)
  const ports = pluginPorts("team", { calls, states, settings: {} as PluginSettings }, rename)
  try {
    assert.equal(await Effect.runPromise(ports.call(caller, "acme/a/old", null, { cause, lifetime, installationId })), "called")
    assert.equal(await Effect.runPromise(ports.readForeign(caller, "acme/a/old", undefined, cause)), "stored")
    assert.deepEqual(seen, [["team", "acme/a/new"], ["team", "acme/a/new"]])
  } finally {
    lifetime.release()
  }
})
