import type { ManifestAction, ManifestOperation } from "@extension-foundation/core"
import { Effect } from "effect"
import type { TestActions as Actions } from "./support.ts"
import type { AccessRequest } from "../../../src/features/access/contracts/access.ts"
import { titled } from "./behaviors.ts"
import { contribution, manifest, operation } from "./manifests.ts"
import { active, cause, world } from "./support.ts"
import type { Handler, World } from "./support.ts"

export const op = "acme/app/save"
export const input = { title: "a" }
export const none = { revision: 1, picked: {}, order: {} }

export const app = (extra: Partial<ManifestOperation> = {}) =>
  manifest("acme/app", {
    operations: [operation(op, extra)],
    contributes: [contribution("acme/app/h", "handle", op)],
  })

export const plugin = (name: string, action: ManifestAction) =>
  manifest(`x/${name}`, { contributes: [contribution(`x/${name}/p`, action, op)] })

export const setup = (handlers: Readonly<Record<string, Handler>> = {}): World => {
  const state = world()
  state.handlers.set("acme/app/h", (invocation) => Effect.succeed({ title: `saved:${titled(invocation.input)}` }))
  for (const [id, handler] of Object.entries(handlers)) {
    state.handlers.set(id, handler)
  }
  return state
}

export const request = (extra: Partial<AccessRequest> = {}): AccessRequest => ({
  area: "team",
  target: op,
  input,
  cause: cause(),
  ...extra,
})

export const refresh = (actions: Actions, ...manifests: readonly ReturnType<typeof manifest>[]) =>
  actions.refresh("team", active(...manifests), none, new Set()).pipe(Effect.tap(() => actions.resume("team")))

/** Lets the workers and forked fibers run until nothing new happens. */
export const settle = (state: World) =>
  Effect.gen(function* () {
    let seen = -1
    while (seen !== state.journal.length + state.diagnostics.length) {
      seen = state.journal.length + state.diagnostics.length
      for (let turn = 0; turn < 50; turn += 1) {
        yield* Effect.yieldNow
      }
    }
  })

export const codes = (state: World) => state.diagnostics.map(({ code }) => code)
export const runs = (state: World, id: string) => state.journal.filter((line) => line.startsWith(`${id} `))
