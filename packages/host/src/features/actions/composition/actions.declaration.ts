import { RootLifetimeContract } from "../../root-lifetime/composition/root-lifetime.contracts.ts"
import { declareModule } from "@get-modular/assembly"
import { required } from "@get-modular/core"
import { AccessContract, CapabilitiesContract } from "../../access/composition/access.contracts.ts"
import { DiagnosticsContract } from "../../diagnostics/composition/diagnostics.contracts.ts"
import { HistoryContract } from "../../history/composition/history.contracts.ts"
import { PluginStorageContract } from "../../installations/composition/installations.contracts.ts"
import { RunningContract } from "../../running/composition/running.contracts.ts"
import { ActionsContract, ApplicationCollectionsContract, ApplicationEventsContract } from "./actions.contracts.ts"

export const actionsDeclaration = declareModule({
  moduleId: "extension-foundation/host/actions",
  implementationId: "extension-foundation/host/actions/default",
  owner: { authority: "extension-foundation", path: ["host"] },
  provides: [ActionsContract.provide()],
  slots: [RootLifetimeContract.slot("root-lifetime", required()),
    RunningContract.slot("running", required()),
    AccessContract.slot("access", required()),
    CapabilitiesContract.slot("capabilities", required()),
    DiagnosticsContract.slot("diagnostics", required()),
    ApplicationEventsContract.slot("events", required()),
    ApplicationCollectionsContract.slot("collections", required()),
    PluginStorageContract.slot("storage", required()),
    HistoryContract.slot("history", required()),
  ],
})
