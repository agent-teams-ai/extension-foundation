import { RootLifetimeContract } from "../../root-lifetime/composition/root-lifetime.contracts.ts"
import { declareModule } from "@get-modular/assembly"
import { required } from "@get-modular/core"
import {
  AccessContract,
  ActionsContract,
  CallsContract,
  CapabilitiesContract,
  HistoryContract,
} from "./calls.contracts.ts"

export const callsDeclaration = declareModule({
  moduleId: "extension-foundation/host/calls",
  implementationId: "extension-foundation/host/calls/default",
  owner: { authority: "extension-foundation", path: ["host"] },
  provides: [CallsContract.provide()],
  slots: [RootLifetimeContract.slot("root-lifetime", required()),
    ActionsContract.slot("actions", required()),
    AccessContract.slot("access", required()),
    CapabilitiesContract.slot("capabilities", required()),
    HistoryContract.slot("history", required()),
  ],
})
