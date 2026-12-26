import { input } from "@get-modular/effect"
import type { AccessPorts } from "../features/access/composition/access.contracts.ts"
import type { ActionsPorts } from "../features/actions/composition/actions.contracts.ts"
import type { CallsPorts } from "../features/calls/composition/calls.contracts.ts"
import type { CommandsPorts } from "../features/commands/composition/commands.contracts.ts"
import type { DiagnosticsPorts } from "../features/diagnostics/composition/diagnostics.contracts.ts"
import type { HistoryPorts } from "../features/history/composition/history.contracts.ts"
import type { InstallationsPorts } from "../features/installations/composition/installations.contracts.ts"
import type { PackagesPorts } from "../features/packages/composition/packages.contracts.ts"
import type { RelationGraphPorts } from "../features/relation-graph/composition/relation-graph.contracts.ts"
import type { RunningPorts } from "../features/running/composition/running.contracts.ts"
import type { InstanceFactoryPorts } from "./instance-factory.module.ts"
import {
  capabilitiesInputDeclaration,
  eventsInputDeclaration,
  filesInputDeclaration,
  sourcesInputDeclaration,
  storageInputDeclaration,
} from "./host-inputs.declaration.ts"

export interface HostPorts extends
  AccessPorts, ActionsPorts, CallsPorts, CommandsPorts, DiagnosticsPorts, HistoryPorts, InstallationsPorts,
  PackagesPorts,
  RelationGraphPorts, RunningPorts, InstanceFactoryPorts {}

/** What the application gives the Host; the Host borrows it and never closes it. */
export const hostInputs = {
  storage: input<HostPorts>()(storageInputDeclaration),
  files: input<HostPorts>()(filesInputDeclaration),
  capabilities: input<HostPorts>()(capabilitiesInputDeclaration),
  events: input<HostPorts>()(eventsInputDeclaration),
  sources: input<HostPorts>()(sourcesInputDeclaration),
}
