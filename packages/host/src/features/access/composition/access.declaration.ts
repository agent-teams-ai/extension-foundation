import { declareModule } from "@get-modular/assembly"
import { required } from "@get-modular/core"
import { DiagnosticsContract } from "../../diagnostics/composition/diagnostics.contracts.ts"
import { GrantsContract } from "../../grants/composition/grants.contracts.ts"
import { QuestionsContract } from "../../questions/composition/questions.contracts.ts"
import { RightsContract } from "../../rights/composition/rights.contracts.ts"
import { PluginSettingsContract } from "../../settings/composition/settings.contracts.ts"
import { AccessContract, CapabilitiesContract } from "./access.contracts.ts"

export const testAccessDeclaration = declareModule({
  moduleId: "extension-foundation/host/access",
  implementationId: "extension-foundation/host/access/test-allow-all",
  owner: { authority: "extension-foundation", path: ["host"] },
  provides: [AccessContract.provide()],
  slots: [],
})

export const accessDeclaration = declareModule({
  moduleId: "extension-foundation/host/access",
  implementationId: "extension-foundation/host/access/default",
  owner: { authority: "extension-foundation", path: ["host"] },
  provides: [AccessContract.provide()],
  slots: [
    RightsContract.slot("rights", required()),
    GrantsContract.slot("grants", required()),
    QuestionsContract.slot("questions", required()),
    CapabilitiesContract.slot("capabilities", required()),
    PluginSettingsContract.slot("settings", required()),
    DiagnosticsContract.slot("diagnostics", required()),
  ],
})
