import { declareModule } from "@get-modular/assembly"
import { required } from "@get-modular/core"
import { GrantsContract, AccessContract, GuardedStatesContract, PluginStatesContract, RightsContract } from "./guarded-states.contracts.ts"

export const guardedStatesDeclaration = declareModule({
  moduleId: "extension-foundation/host/guarded-states",
  implementationId: "extension-foundation/host/guarded-states/default",
  owner: { authority: "extension-foundation", path: ["host"] },
  provides: [GuardedStatesContract.provide()],
  slots: [
    PluginStatesContract.slot("plugin-states", required()),
    GrantsContract.slot("grants", required()),
    AccessContract.slot("access", required()),
    RightsContract.slot("rights", required()),
  ],
})
