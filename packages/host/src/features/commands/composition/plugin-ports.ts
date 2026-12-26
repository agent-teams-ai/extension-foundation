import { Effect } from "effect"
import type { Calls } from "../../calls/contracts/calls.ts"
import { InvalidValue } from "../../installations/contracts/errors.ts"
import type { Installations } from "../../installations/contracts/installations.ts"
import type { PluginStates } from "../../installations/contracts/plugin-states.ts"
import { CallFailed } from "../../plugin-instance/contracts/errors.ts"
import type { PluginPorts } from "../../plugin-instance/contracts/instance-factory.ts"

/** The first two segments of a state ID name the plugin that owns it. */
const ownerOf = (state: string): string => state.split("/").slice(0, 2).join("/")

const unreadable = () => new CallFailed({ code: "failed", retry: "never" })

/** A plugin lets others read only a state it declares with `allow: ["read"]`. */
const opened = (installations: Installations, area: string, state: string) =>
  Effect.gen(function* () {
    const found = yield* installations.get({ area, plugin: ownerOf(state) })
    const manifest = found === undefined ? undefined : yield* installations.manifest(area, found.digest)
    return manifest?.state.some((entry) => entry.id === state && entry.allow.includes("read")) === true
  })

export interface Neighbours {
  readonly calls: Calls
  readonly states: PluginStates
  readonly installations: Installations
}

/** The ports every plugin instance of one area gets. */
export const pluginPorts = (area: string, { calls, states, installations }: Neighbours): PluginPorts =>
  Object.freeze({
    call: (caller, target, input, cause) => calls.call({ area, target, input, caller, cause }),
    states,
    // The settings module joins the Host with its secret store; until then nothing that needs settings starts.
    settings: (key) => Effect.fail(new InvalidValue({ target: key.plugin, problems: ["settings are not wired yet"] })),
    // Until the permission step: a plain read, as the subject of the cause, of a state that is open to others.
    readForeign: (_caller, state, itemKey, cause) =>
      Effect.gen(function* () {
        if (!(yield* opened(installations, area, state).pipe(Effect.mapError(unreadable)))) {
          return yield* Effect.fail(new CallFailed({ code: "denied", retry: "never" }))
        }
        const ref = {
          key: { area, plugin: ownerOf(state) },
          state,
          subject: cause.subject,
          ...(itemKey === undefined ? {} : { itemKey }),
        }
        return (yield* states.read(ref).pipe(Effect.mapError(unreadable))).value
      }),
  } satisfies PluginPorts)
