import { versionChangesGroup } from "../features/version-changes/composition/version-changes.group.ts"
import { newerVersionsGroup } from "../features/newer-versions/composition/newer-versions.group.ts"
import { connectionsGroup } from "../features/connections/composition/connections.group.ts"
import { placeChoicesGroup } from "../features/place-choices/composition/place-choices.group.ts"
import { rootLifetimeGroup } from "../features/root-lifetime/composition/root-lifetime.group.ts"
import { accessGroup } from "../features/access/composition/access.group.ts"
import { actionsGroup } from "../features/actions/composition/actions.group.ts"
import { callsGroup } from "../features/calls/composition/calls.group.ts"
import { commandsGroup } from "../features/commands/composition/commands.group.ts"
import { diagnosticsGroup } from "../features/diagnostics/composition/diagnostics.group.ts"
import { historyGroup } from "../features/history/composition/history.group.ts"
import { installationsGroup } from "../features/installations/composition/installations.group.ts"
import { packagesGroup } from "../features/packages/composition/packages.group.ts"
import { relationGraphGroup } from "../features/relation-graph/composition/relation-graph.group.ts"
import { runningGroup } from "../features/running/composition/running.group.ts"
import { capabilitiesGroup } from "../features/capabilities/composition/capabilities.group.ts"
import { grantsGroup } from "../features/grants/composition/grants.group.ts"
import { guardedStatesGroup } from "../features/guarded-states/composition/guarded-states.group.ts"
import { namesGroup } from "../features/names/composition/names.group.ts"
import { networkGroup } from "../features/network/composition/network.group.ts"
import { permissionSummaryGroup } from "../features/permission-summary/composition/permission-summary.group.ts"
import { questionsGroup } from "../features/questions/composition/questions.group.ts"
import { settingsGroup } from "../features/settings/composition/settings.group.ts"
import { instancesGroup } from "./instances.group.ts"

/** The production module list; TEST roots consume these same module instances. */
export const hostModules = [
  rootLifetimeGroup, accessGroup, actionsGroup, callsGroup, capabilitiesGroup, commandsGroup, connectionsGroup, diagnosticsGroup, grantsGroup,
  guardedStatesGroup, historyGroup, installationsGroup, instancesGroup, namesGroup, networkGroup, packagesGroup,
  versionChangesGroup, newerVersionsGroup, placeChoicesGroup, permissionSummaryGroup, questionsGroup, relationGraphGroup, runningGroup, settingsGroup,
] as const
