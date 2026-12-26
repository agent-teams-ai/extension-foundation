import assert from "node:assert/strict"
import test from "node:test"
import type { Manifest } from "@extension-foundation/core"
import { Effect, Exit } from "effect"
import type { Calls } from "../../../src/features/calls/contracts/calls.ts"
import { pluginPorts } from "../../../src/features/commands/composition/plugin-ports.ts"
import type { Installations } from "../../../src/features/installations/contracts/installations.ts"
import type { PluginStates, StateRef } from "../../../src/features/installations/contracts/plugin-states.ts"
import { CallFailed } from "../../../src/features/plugin-instance/contracts/errors.ts"

const caller = { plugin: "bob/b", version: "1.0.0", contribution: "bob/b/main" }
const cause = { activity: "a", root: "a", depth: 0, deadline: 1, subject: { kind: "person", id: "ann" } } as const

const state = (id: string, allow: readonly "read"[]) => ({
  id, value: { type: "string" }, initial: "", keep: "always", for: "everyone", allow,
})
const manifest = { state: [state("acme/a/open", ["read"]), state("acme/a/closed", [])] }

const setup = () => {
  const read: StateRef[] = []
  const installations = {
    get: ({ plugin }: { readonly plugin: string }) => Effect.succeed(plugin === "acme/a" ? { digest: "d" } : undefined),
    manifest: () => Effect.succeed(manifest as unknown as Manifest),
  } as unknown as Installations
  const states = {
    read: (ref: StateRef) =>
      Effect.sync(() => {
        read.push(ref)
        return { revision: 1, value: "stored", activity: undefined }
      }),
  } as unknown as PluginStates
  const ports = pluginPorts("team", { calls: {} as Calls, states, installations })
  return { read, foreign: (id: string) => Effect.runPromiseExit(ports.readForeign(caller, id, undefined, cause)) }
}

test("a state open to others is read from the area of the ports", async () => {
  const { read, foreign } = setup()
  assert.deepEqual(await foreign("acme/a/open"), Exit.succeed("stored"))
  assert.deepEqual(read.map((ref) => ref.key), [{ area: "team", plugin: "acme/a" }])
})

test("a state without `allow: [\"read\"]`, an unknown one and one of a missing plugin are refused unread", async () => {
  const { read, foreign } = setup()
  for (const id of ["acme/a/closed", "acme/a/none", "carol/c/open"]) {
    assert.deepEqual(await foreign(id), Exit.fail(new CallFailed({ code: "denied", retry: "never" })), id)
  }
  assert.deepEqual(read, [])
})
