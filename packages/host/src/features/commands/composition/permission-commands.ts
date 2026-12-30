import { Effect } from "effect"
import { allow } from "../application/use-cases/allow.ts"
import { answer } from "../application/use-cases/answer.ts"
import { readQuestions } from "../application/use-cases/read-questions.ts"
import { readHistory } from "../application/use-cases/history.ts"
import { moveObject } from "../application/use-cases/move-object.ts"
import { readPermissions } from "../application/use-cases/read-permissions.ts"
import { revoke } from "../application/use-cases/revoke.ts"
import { trust } from "../application/use-cases/trust.ts"
import { reviewSettings } from "../application/use-cases/review-settings.ts"
import { saveSettingsReviewed } from "../application/use-cases/save-settings-reviewed.ts"
import { readSettings } from "../application/use-cases/read-settings.ts"
import { saveSettings } from "../application/use-cases/save-settings.ts"
import type { AreaState } from "../application/records/area-state.ts"
import type { AreaCommands } from "../contracts/commands.ts"
import { settingsEditInput, settingsInput, settingsSubject } from "./settings-input.ts"
import { answerInput } from "./answer-input.ts"
import { reading } from "./gate.ts"
import type { Turns } from "./gate.ts"
import type { Wired } from "./wiring.ts"

type PermissionCommands = Pick<
  AreaCommands,
  | "questions" | "answer" | "permissions" | "allow" | "revoke" | "trust" | "settings" | "saveSettings" | "history"
  | "objectRemoved" | "objectRenamed" | "readSettings" | "saveSettingsReviewed"
>

/** The commands about who may do what, the settings and the history. */
export function permissionCommands(wired: Wired, state: AreaState, { gate, changing }: Turns): PermissionCommands {
  return {
    readSettings: (plugin, owner, by) => reading(gate, reviewSettings(wired, state, {
      plugin, owner, by, review: (key) => wired.permissions.settings.review(key, by, owner),
    })),
    saveSettingsReviewed: (plugin, edit, by) => {
      const captured = settingsEditInput(edit)
      const actor = settingsSubject(by)
      return changing(captured === undefined ? Effect.fail(wired.failures.refused("bad-value")) :
        saveSettingsReviewed(wired, state, { plugin, owner: captured.expected.owner, by: actor, names: Object.keys(captured.values),
          save: (key, authorize) => wired.permissions.settings.saveAdmitted(key, actor, captured, authorize) }))
    },
    questions: (by) => reading(gate, readQuestions(wired, state, by)),
    answer: (...args) => {
      const input = answerInput(...args)
      return changing(input === undefined
        ? Effect.fail(wired.failures.refused("bad-value"))
        : answer(wired, state, input))
    },
    permissions: (plugin, by) => reading(gate, readPermissions(wired, state, { plugin, by })),
    allow: (plugin, wanted, by) => changing(allow(wired, state, { plugin, wanted, by })),
    revoke: (plugin, ids, by) => changing(revoke(wired, state, { plugin, ids, by })),
    trust: (plugin, on, by, everyone) => changing(trust(wired, state, { plugin, on, by, everyone: everyone === true })),
    settings: (plugin, by) => reading(gate, readSettings(wired, state, plugin, by)),
    saveSettings: (plugin, values, by, shown) => {
      const captured = settingsInput(values, shown)
      const actor = settingsSubject(by)
      return changing(captured === undefined ? Effect.fail(wired.failures.refused("bad-value")) :
        saveSettings(wired, state, { plugin, by: actor, ...captured }))
    },
    history: (filter, limit, by) => reading(gate, readHistory(wired, state.area, { filter, limit, by })),
    objectRemoved: (object) => changing(moveObject(wired, state.area, { from: object, to: undefined })),
    objectRenamed: (from, to) => changing(moveObject(wired, state.area, { from, to })),
  }
}
