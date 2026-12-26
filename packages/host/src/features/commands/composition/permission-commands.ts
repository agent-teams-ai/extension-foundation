import { allow } from "../application/use-cases/allow.ts"
import { answer } from "../application/use-cases/answer.ts"
import { readQuestions } from "../application/use-cases/read-questions.ts"
import { readHistory } from "../application/use-cases/history.ts"
import { moveObject } from "../application/use-cases/move-object.ts"
import { readPermissions } from "../application/use-cases/read-permissions.ts"
import { revoke } from "../application/use-cases/revoke.ts"
import { trust } from "../application/use-cases/trust.ts"
import { readSettings } from "../application/use-cases/read-settings.ts"
import { saveSettings } from "../application/use-cases/save-settings.ts"
import type { AreaState } from "../application/records/area-state.ts"
import type { AreaCommands } from "../contracts/commands.ts"
import { reading } from "./gate.ts"
import type { Turns } from "./gate.ts"
import type { Wired } from "./wiring.ts"

type PermissionCommands = Pick<
  AreaCommands,
  | "questions" | "answer" | "permissions" | "allow" | "revoke" | "trust" | "settings" | "saveSettings" | "history"
  | "objectRemoved" | "objectRenamed"
>

/** The commands about who may do what, the settings and the history. */
export function permissionCommands(wired: Wired, state: AreaState, { gate, changing }: Turns): PermissionCommands {
  return {
    questions: (by) => reading(gate, readQuestions(wired, state, by)),
    answer: (question, given, by, wider) => {
      const { id, revision } = question
      // `wider` comes from the caller: only its two fields are taken, and nothing in it can name who answers.
      const object = wider?.object
      return changing(answer(wired, state, {
        ...(object === undefined ? {} : { object }),
        ...(wider?.everyone === true ? { everyone: true as const } : {}),
        id,
        revision,
        answer: given,
        by,
      }))
    },
    permissions: (plugin, by) => reading(gate, readPermissions(wired, state, { plugin, by })),
    allow: (plugin, wanted, by) => changing(allow(wired, state, { plugin, wanted, by })),
    revoke: (plugin, ids, by) => changing(revoke(wired, state, { plugin, ids, by })),
    trust: (plugin, on, by, everyone) => changing(trust(wired, state, { plugin, on, by, everyone: everyone === true })),
    settings: (plugin, by) => reading(gate, readSettings(wired, state, plugin, by)),
    saveSettings: (plugin, values, by, shown) =>
      changing(saveSettings(wired, state, { plugin, values, by, ...(shown === undefined ? {} : { shown }) })),
    history: (filter, limit, by) => reading(gate, readHistory(wired, state.area, { filter, limit, by })),
    objectRemoved: (object) => changing(moveObject(wired, state.area, { from: object, to: undefined })),
    objectRenamed: (from, to) => changing(moveObject(wired, state.area, { from, to })),
  }
}
