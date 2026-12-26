import { Effect } from "effect"
import type { Calls } from "../../calls/contracts/calls.ts"
import type { PluginStates } from "../../installations/contracts/plugin-states.ts"
import { CallFailed } from "../../plugin-instance/contracts/errors.ts"
import type { PluginPorts } from "../../plugin-instance/contracts/instance-factory.ts"

/** The first two segments of a state ID name the plugin that owns it. */
const ownerOf = (state: string): string => state.split("/").slice(0, 2).join("/")

/** The ports every plugin instance of one area gets. */
export const pluginPorts = (area: string, calls: Calls, states: PluginStates): PluginPorts =>
  Object.freeze({
    call: (caller, target, input, cause) => calls.call({ area, target, input, caller, cause }),
    states,
    // Until the permission step: a plain read, as the subject of the cause.
    readForeign: (_caller, state, itemKey, cause) => {
      const ref = {
        key: { area, plugin: ownerOf(state) },
        state,
        subject: cause.subject,
        ...(itemKey === undefined ? {} : { itemKey }),
      }
      return states.read(ref).pipe(
        Effect.map((found) => found.value),
        Effect.mapError(() => new CallFailed({ code: "failed", retry: "never" })),
      )
    },
  } satisfies PluginPorts)
