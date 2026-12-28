import assert from "node:assert/strict"
import test from "node:test"
import { Effect } from "effect"
import { contribution, manifest, operation } from "./manifests.ts"
import { active, cause, withActions, world } from "./support.ts"

test("a new installation revokes a same-manifest plan before publication; the same identity reuses it", async () => {
  const target = "x/a/run"
  const app = manifest("x/a", { operations: [operation(target)], contributes: [contribution("x/a/handler", "handle", target)] })
  const installed = active(app)
  const choices = { revision: 1, picked: {}, order: {} }
  const state = world()
  await withActions(state, (actions) => Effect.scoped(Effect.gen(function* () {
    yield* actions.refresh("team", installed, choices, new Set())
    assert.deepEqual(state.refreshed[0]?.facts.installations, installed.map(({ installation }) => ({
      plugin: installation.key.plugin, installationId: installation.installationId,
    })))
    const entry = yield* Effect.acquireRelease(Effect.sync(() => actions.capture({ area: "team", target, input: {}, cause: cause() })),
      (captured) => captured?.release ?? Effect.void)
    assert.ok(entry)
    yield* actions.prepare("team", installed, choices, new Set()).publish
    assert.equal(entry.current(), true)
    const reinstalled = installed.map((value) => ({ ...value, installation: { ...value.installation,
      installationId: `${value.installation.installationId}:fresh`,
    } }))
    const candidate = actions.prepare("team", reinstalled, choices, new Set())
    assert.equal(entry.current(), false, "the old physical admission cannot retain fresh-lifetime policy")
    yield* candidate.publish
    assert.deepEqual(state.refreshed.at(-1)?.facts.installations, reinstalled.map(({ installation }) => ({
      plugin: installation.key.plugin, installationId: installation.installationId,
    })))
  })))
})
