import { VersionChangesContract } from "../../version-changes/composition/version-changes.contracts.ts"
import { NewerVersionsContract } from "../../newer-versions/composition/newer-versions.contracts.ts"
import { PlaceChoicesContract } from "../../place-choices/composition/place-choices.contracts.ts"
import { defineContract } from "@get-modular/assembly"
import type { CapabilitiesOf } from "@get-modular/assembly"
import { AccessContract, CapabilitiesContract } from "../../access/composition/access.contracts.ts"
import { GrantsContract } from "../../grants/composition/grants.contracts.ts"
import { GuardedStatesContract } from "../../guarded-states/composition/guarded-states.contracts.ts"
import { HistoryContract } from "../../history/composition/history.contracts.ts"
import { NamesContract } from "../../names/composition/names.contracts.ts"
import { PermissionSummaryContract } from "../../permission-summary/composition/permission-summary.contracts.ts"
import { QuestionsContract } from "../../questions/composition/questions.contracts.ts"
import { RightsContract } from "../../rights/composition/rights.contracts.ts"
import { PluginSettingsContract } from "../../settings/composition/settings.contracts.ts"
import { ActionsContract } from "../../actions/composition/actions.contracts.ts"
import { CallsContract } from "../../calls/composition/calls.contracts.ts"
import { DiagnosticsContract } from "../../diagnostics/composition/diagnostics.contracts.ts"
import { InstallationSessionContract, InstallationCustodyContract, ArchiveContract, StateSetsContract, InstallationsContract, PluginStatesContract } from "../../installations/composition/installations.contracts.ts"
import { PackagesContract } from "../../packages/composition/packages.contracts.ts"
import { PluginFilesContract } from "../../plugin-instance/composition/plugin-instance.contracts.ts"
import { RelationGraphContract } from "../../relation-graph/composition/relation-graph.contracts.ts"
import { RunningContract } from "../../running/composition/running.contracts.ts"
import type { Commands } from "../contracts/commands.ts"

/** The slots of `commands`. */
export {
  VersionChangesContract, NewerVersionsContract, InstallationSessionContract, InstallationCustodyContract,
  PlaceChoicesContract,
  AccessContract,
  ActionsContract,
  CallsContract,
  CapabilitiesContract,
  DiagnosticsContract,
  GrantsContract,
  GuardedStatesContract,
  HistoryContract,
  ArchiveContract,
  StateSetsContract,
  InstallationsContract,
  NamesContract,
  PermissionSummaryContract,
  PackagesContract,
  PluginFilesContract,
  PluginSettingsContract,
  PluginStatesContract,
  QuestionsContract,
  RelationGraphContract,
  RightsContract,
  RunningContract,
}

export const CommandsContract = defineContract<Commands>()({ id: "extension-foundation/host/commands", revision: 12 })

export interface CommandsPorts extends CapabilitiesOf<
  | typeof VersionChangesContract
  | typeof NewerVersionsContract
  | typeof InstallationSessionContract
  | typeof InstallationCustodyContract
  | typeof PlaceChoicesContract
  | typeof ArchiveContract
  | typeof StateSetsContract
  | typeof CommandsContract
  | typeof InstallationsContract
  | typeof PluginStatesContract
  | typeof RunningContract
  | typeof ActionsContract
  | typeof CallsContract
  | typeof RelationGraphContract
  | typeof PackagesContract
  | typeof DiagnosticsContract
  | typeof PluginFilesContract
  | typeof CapabilitiesContract
  | typeof AccessContract
  | typeof GuardedStatesContract
  | typeof PluginSettingsContract
  | typeof GrantsContract
  | typeof QuestionsContract
  | typeof HistoryContract
  | typeof RightsContract
  | typeof NamesContract
  | typeof PermissionSummaryContract
> {}
