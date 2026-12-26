import { canonicalJson } from "@extension-foundation/core"
import type { EffectKind, Json } from "@extension-foundation/core"

export interface ObjectRef { readonly type: string; readonly id: readonly string[]; readonly revision?: string }
export interface Subject { readonly kind: "person" | "agent" | "service"; readonly id: string; readonly for?: string }
export interface Caller { readonly plugin: string; readonly version: string; readonly contribution: string }
export interface StartedLine {
  readonly kind: "started"; readonly id: string; readonly area: string; readonly at: number; readonly activity: string
  readonly outer?: string; readonly root: string; readonly subject: Subject; readonly caller?: Caller
  readonly target: string; readonly effect: EffectKind; readonly objects: readonly ObjectRef[]
}
export interface FinishedLine {
  readonly kind: "finished"; readonly id: string; readonly area: string; readonly at: number; readonly activity: string
  readonly plugin?: string; readonly result: string; readonly objects: readonly ObjectRef[]; readonly unknownObjects?: true
}
export interface DecisionLine {
  readonly kind: "decision"; readonly id: string; readonly area: string; readonly at: number; readonly plugin: string
  readonly by: Subject; readonly what: string; readonly target?: string; readonly objects: readonly ObjectRef[]
}
export type Line = StartedLine | FinishedLine | DecisionLine
export type Start = Omit<StartedLine, "kind" | "id" | "at">
export type Decided = Omit<DecisionLine, "kind" | "id" | "at">
export interface Outcome {
  readonly code: string
  readonly objects?: readonly ObjectRef[]
  readonly unknownObjects?: true
}

export const MAXIMUM_DONE = 100

// A line holds IDs, revisions and codes; a code nobody knows could be a text.
const codes: ReadonlySet<string> = new Set([
  "done", "cascade-limit", "unavailable", "denied", "timeout", "cancelled", "failed", "limited",
])

export const resultCode = (code: string): string => (codes.has(code) ? code : "failed")

// Field by field, so that nothing a caller left on a value gets into a line.
export const objectCopy = ({ type, id, revision }: ObjectRef) =>
  ({ type, id: [...id], ...(revision === undefined ? {} : { revision }) })

const subjectCopy = ({ kind, id, for: owner }: Subject): Subject =>
  ({ kind, id, ...(owner === undefined ? {} : { for: owner }) })

export const startedLine = (id: string, at: number, given: Start): StartedLine => {
  const { area, activity, outer, root, subject, caller, target, effect, objects } = given
  return {
    kind: "started", id, area, at, activity, root, subject: subjectCopy(subject), target, effect,
    objects: objects.map(objectCopy),
    ...(outer === undefined ? {} : { outer }),
    ...(caller === undefined
      ? {}
      : { caller: { plugin: caller.plugin, version: caller.version, contribution: caller.contribution } }),
  }
}

export interface Ended { readonly area: string; readonly activity: string; readonly plugin?: string }

export const finishedLine = (id: string, at: number, ended: Ended, outcome: Outcome): FinishedLine => {
  const { area, activity, plugin } = ended
  return {
    kind: "finished", id, area, at, activity, result: resultCode(outcome.code),
    objects: (outcome.objects ?? []).map(objectCopy),
    ...(plugin === undefined ? {} : { plugin }),
    ...(outcome.unknownObjects === undefined ? {} : { unknownObjects: true }),
  }
}

export const decisionLine = (id: string, at: number, given: Decided): DecisionLine => {
  const { area, plugin, by, what, target, objects } = given
  return {
    kind: "decision", id, area, at, plugin, by: subjectCopy(by), what, objects: objects.map(objectCopy),
    ...(target === undefined ? {} : { target }),
  }
}

// `what` of an answered question ends with its ID and revision: such a decision is taken only once.
const namesRevision = /#\d+$/

/** What identifies a decision that may be written again after a crash; nothing for one that may repeat. */
export function onceOnly({ area, plugin, by, what, target, objects }: Decided): string | undefined {
  if (!namesRevision.test(what)) {
    return undefined
  }
  return canonicalJson({
    area, plugin, what, by: { ...subjectCopy(by) }, target: target ?? null, objects: objects.map(objectCopy),
  })
}

/** One finished step of a partly done operation. */
export const step = (target: string, objects: readonly ObjectRef[]): Json =>
  ({ target, objects: objects.map(objectCopy) })
