import { Effect, Option } from "effect"
import type { Failures } from "../ports/failures.ts"
import type { Activities, Decided, Rights } from "../ports/permissions.ts"
import type { Subject } from "../ports/records.ts"

export interface Guarding {
  readonly permissions: { readonly rights: Rights; readonly history: Activities<unknown> }
  readonly failures: Failures
}

const RIGHTS_LIMIT = 5000

/** Whether `subject` may manage the area. No answer, an error or anything but one `true` is no. */
export const manages = ({ permissions }: Guarding, area: string, subject: Subject) =>
  Effect.tryPromise(() => permissions.rights.may(subject, area, [{ action: "host/manage", effect: "change" }])).pipe(
    Effect.map((answers) => answers.length === 1 && answers.at(0) === true),
    Effect.timeoutOption(RIGHTS_LIMIT),
    Effect.map(Option.getOrElse(() => false)),
    Effect.orElseSucceed(() => false),
  )

export const refuse = ({ failures }: Guarding, code: string) => Effect.fail(failures.refused(code))

export const requireManage = (guarding: Guarding, area: string, by: Subject) =>
  Effect.flatMap(manages(guarding, area, by), (may) => (may ? Effect.void : refuse(guarding, "not-allowed")))

/** A service or an agent decides nothing about permissions and settings. */
export const requirePerson = (guarding: Guarding, by: Subject) =>
  by.kind === "person" ? Effect.void : refuse(guarding, "not-allowed")

/** How grants and questions name a person; an agent is seen as the one it works for. */
export const ownerName = ({ kind, id, for: owner }: Subject): string => `person:${kind === "person" ? id : owner}`

/** A decision is written before anything changes: if it cannot be stored, the command does nothing. */
export const note = ({ permissions }: Guarding, line: Decided) => permissions.history.decided(line)

/** Taking a permission away works whatever the history does. */
export const noteIfPossible = (guarding: Guarding, line: Decided) =>
  note(guarding, line).pipe(
    Effect.catchCause(() => Effect.logWarning("a decision could not be written to the history")),
  )
