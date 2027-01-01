import { declareModule } from "@get-modular/assembly"
import { required } from "@get-modular/core"
import { CommandsContract, ConnectionsContract, GrantsContract, PlaceChoicesContract, QuestionsContract } from "./connections.contracts.ts"

export const connectionsDeclaration = declareModule({
  moduleId: "extension-foundation/host/connections",
  implementationId: "extension-foundation/host/connections/default",
  owner: { authority: "extension-foundation", path: ["host"] },
  provides: [ConnectionsContract.provide()],
  slots: [
    CommandsContract.slot("commands", required()),
    GrantsContract.slot("grants", required()),
    PlaceChoicesContract.slot("place-choices", required()),
    QuestionsContract.slot("questions", required()),
  ],
})
