import type { VersionChangesPorts } from "../features/version-changes/composition/version-changes.contracts.ts"
import type { NewerVersionsPorts } from "../features/newer-versions/composition/newer-versions.contracts.ts"
import type { RootLifetimePorts } from "../features/root-lifetime/composition/root-lifetime.contracts.ts"
import { input } from "@get-modular/effect"
import type { AccessDecisionPorts, AccessPorts } from "../features/access/composition/access.contracts.ts"
import type { ActionsPorts } from "../features/actions/composition/actions.contracts.ts"
import type { CapabilitiesPorts } from "../features/capabilities/composition/capabilities.contracts.ts"
import type { CallsPorts } from "../features/calls/composition/calls.contracts.ts"
import type { CommandsPorts } from "../features/commands/composition/commands.contracts.ts"
import type { ConnectionsPorts } from "../features/connections/composition/connections.contracts.ts"
import type { DiagnosticsPorts } from "../features/diagnostics/composition/diagnostics.contracts.ts"
import type { HistoryPorts } from "../features/history/composition/history.contracts.ts"
import type { GrantsPorts } from "../features/grants/composition/grants.contracts.ts"
import type { GuardedStatesPorts } from "../features/guarded-states/composition/guarded-states.contracts.ts"
import type { NamesPorts } from "../features/names/composition/names.contracts.ts"
import type { NetworkPorts } from "../features/network/composition/network.contracts.ts"
import type { PermissionSummaryPorts } from "../features/permission-summary/composition/permission-summary.contracts.ts"
import type { QuestionsPorts } from "../features/questions/composition/questions.contracts.ts"
import type { SettingsPorts } from "../features/settings/composition/settings.contracts.ts"
import type { InstallationsPorts } from "../features/installations/composition/installations.contracts.ts"
import type { PackagesPorts } from "../features/packages/composition/packages.contracts.ts"
import type { RelationGraphPorts } from "../features/relation-graph/composition/relation-graph.contracts.ts"
import type { RunningPorts } from "../features/running/composition/running.contracts.ts"
import type { InstanceFactoryPorts } from "./instance-factory.module.ts"
import {
  capabilitiesInputDeclaration,
  collectionsInputDeclaration,
  eventsInputDeclaration,
  filesInputDeclaration,
  historyInputDeclaration,
  networkAllowInputDeclaration,
  networkSendInputDeclaration,
  rightsInputDeclaration,
  secretsInputDeclaration,
  sourcesInputDeclaration,
  storageInputDeclaration,
  scheduleInputDeclaration,
} from "./host-inputs.declaration.ts"

export interface HostPorts extends RootLifetimePorts, VersionChangesPorts, NewerVersionsPorts,
  AccessPorts, AccessDecisionPorts, ActionsPorts, CallsPorts, CapabilitiesPorts, CommandsPorts, ConnectionsPorts, DiagnosticsPorts,
  GrantsPorts, GuardedStatesPorts, HistoryPorts, InstallationsPorts, NamesPorts, NetworkPorts, PackagesPorts,
  PermissionSummaryPorts, QuestionsPorts, RelationGraphPorts, RunningPorts, InstanceFactoryPorts, SettingsPorts {}

/** What the application gives the Host; the Host borrows it and never closes it. */
export const hostInputs = {
  storage: input<HostPorts>()(storageInputDeclaration),
  schedule: input<HostPorts>()(scheduleInputDeclaration),
  files: input<HostPorts>()(filesInputDeclaration),
  capabilities: input<HostPorts>()(capabilitiesInputDeclaration),
  events: input<HostPorts>()(eventsInputDeclaration),
  collections: input<HostPorts>()(collectionsInputDeclaration),
  sources: input<HostPorts>()(sourcesInputDeclaration),
  networkAllow: input<HostPorts>()(networkAllowInputDeclaration),
  networkSend: input<HostPorts>()(networkSendInputDeclaration),
  rights: input<HostPorts>()(rightsInputDeclaration),
  history: input<HostPorts>()(historyInputDeclaration),
  secrets: input<HostPorts>()(secretsInputDeclaration),
}
