import { inspectChoice } from "../application/use-cases/inspect-choice.ts"
import { chooseReviewed } from "../application/use-cases/reviewed-choice.ts"
import { choose } from "../application/use-cases/choose.ts"
import { reviewedInstall } from "./submit-reviewed.ts"
import { reviewedVersion } from "./submit-version.ts"
import type { Submissions } from "./submissions.ts"
import { reviewInstall } from "../application/use-cases/review-install.ts"
import { reviewRemoval } from "../application/use-cases/review-removal.ts"
import { reviewRollback } from "../application/use-cases/review-rollback.ts"
import { reviewedRemoval } from "./submit-remove.ts"
import { setEnabled } from "../application/use-cases/set-enabled.ts"
import { ordering, picking } from "../domain/choices.ts"
import type { AreaState } from "../application/records/area-state.ts"
import type { AreaCommands } from "../contracts/commands.ts"
import { reading } from "./gate.ts"
import type { Turns } from "./gate.ts"
import type { Wired } from "./wiring.ts"
import type { ReviewAccess } from "../contracts/review-access.ts"
import { captureReviewAccess } from "../application/records/review-access.ts"

const admission = (access: ReviewAccess) => captureReviewAccess(access.connection, access.current)

type PluginCommands = Pick<AreaCommands, "preview" | "install" | "update" | "previewRollback" | "rollback" | "previewRemoval" | "enable" | "disable" | "remove" | "choose" | "order" | "inspectChoice" | "chooseReviewed">

/** The commands that install, switch and choose plugins. */
export function pluginCommands(wired: Wired, state: AreaState, { gate, changing }: Turns, submissions: Submissions): PluginCommands {
  const install = reviewedInstall(wired, state, { gate, changing }, submissions)
  const version = reviewedVersion(wired, state, { gate, changing }, submissions)
  const removal = reviewedRemoval(wired, state, { gate, changing }, submissions)
  return {
    preview: (source, by, access) => reading(gate, reviewInstall(wired, state, { source, by: { ...by }, access: admission(access) })),
    install: (preview, by, choice, access) => reading(gate, install({ preview, by: { ...by }, choice, access: admission(access) })),
    update: (preview, by, access) => reading(gate, version({ preview, by: { ...by }, access: admission(access), decision: { action: "update", choice: "update" } })),
    previewRollback: (plugin, by, access) => reading(gate, reviewRollback(wired, state, { plugin, by: { ...by }, access: admission(access) })),
    rollback: (preview, by, data, access) => reading(gate, version({ preview, by: { ...by }, access: admission(access), decision: { action: "rollback", choice: data } })),
    enable: (plugin, revision, by) => changing(setEnabled(wired, state, { plugin, revision, enabled: true, by })),
    disable: (plugin, revision, by) => changing(setEnabled(wired, state, { plugin, revision, enabled: false, by })),
    previewRemoval: (plugin, by, access) => reading(gate, reviewRemoval(wired, state, { plugin, by: { ...by }, access: admission(access) })),
    remove: (preview, by, choice, access) => reading(gate, removal({ preview, by: { ...by }, choice, access: admission(access) })),
    inspectChoice: (target, contribution, by, access) => reading(gate, inspectChoice(wired, state, { target, contribution, by, access: admission(access) })),
    chooseReviewed: (preview, choice, by, access) => changing(chooseReviewed(wired, state, { preview, choice, by, access: admission(access) })),
    choose: (target, contribution, by) => {
      const what = contribution === undefined ? "choose none" : `choose ${contribution}`
      return changing(choose(wired, state, { by, target, what, change: picking(target, contribution) }))
    },
    order: (target, contributions, by) => {
      const what = `order ${contributions.join(",")}`
      return changing(choose(wired, state, { by, target, what, change: ordering(target, contributions) }))
    },
  }
}
