import { declareModule } from "@get-modular/assembly"
import { required } from "@get-modular/core"
import {
  GrantsContract,
  HistoryContract,
  PluginStorageContract,
  QuestionsContract,
  RightsContract,
} from "./questions.contracts.ts"

export const questionsDeclaration = declareModule({
  moduleId: "extension-foundation/host/questions",
  implementationId: "extension-foundation/host/questions/default",
  owner: { authority: "extension-foundation", path: ["host"] },
  provides: [QuestionsContract.provide()],
  slots: [
    PluginStorageContract.slot("storage", required()),
    GrantsContract.slot("grants", required()),
    RightsContract.slot("rights", required()),
    HistoryContract.slot("history", required()),
  ],
})
