import type { PluginStates } from "../../installations/contracts/plugin-states.ts"
import type { PluginPorts } from "../../plugin-instance/contracts/instance-factory.ts"

export interface GuardedStates extends PluginStates {
  readonly readForeign: PluginPorts["readForeign"]
}
