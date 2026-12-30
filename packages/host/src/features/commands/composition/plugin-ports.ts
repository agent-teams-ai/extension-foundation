import type { Calls } from "../../calls/contracts/calls.ts"
import type { GuardedStates } from "../../guarded-states/contracts/guarded-states.ts"
import type { PluginPorts } from "../../plugin-instance/contracts/instance-factory.ts"
import type { PluginSettings } from "../../settings/contracts/settings.ts"

export interface Neighbours {
  readonly calls: Calls
  readonly states: GuardedStates
  readonly settings: PluginSettings
}

/**
 * The ports every plugin instance of one area gets. `rename` gives the current name of what plugin code still calls by
 * an old one.
 */
export const pluginPorts = (
  area: string,
  { calls, states, settings }: Neighbours,
  rename: (id: string) => string,
): PluginPorts =>
  Object.freeze({
    call: (caller, target, input, { cause, lifetime, installationId, authority }) =>
      calls.callNested({ area, target: rename(target), input, caller, cause, installationId }, lifetime, authority),
    states,
    settings: settings.read,
    readForeign: (caller, state, itemKey, cause) =>
      states.readForeign(area, caller, { state: rename(state), itemKey }, cause),
  } satisfies PluginPorts)
