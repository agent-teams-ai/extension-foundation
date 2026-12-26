import type { Json } from "@extension-foundation/core"
import { sameObject } from "./merge.ts"
import type { AskedObject, Given, Person, StoredQuestion } from "./merge.ts"

export interface AnswerGrant {
  readonly id: string
  readonly contribution: string
  readonly target: string
  readonly object: AskedObject | "every"
  readonly for: string
  readonly answer: "yes" | "no"
  readonly lasts: "once" | "session" | "always"
  readonly limit?: Json
  readonly reads?: readonly string[]
  readonly sends?: readonly string[]
  readonly input?: string
  readonly takesPart?: true
  readonly by: Person
  readonly at: number
}

/** The same eligibility determines the visible choice and whether a submitted choice is valid. */
export const canAnswerOnce = (question: StoredQuestion): boolean =>
  question.for.startsWith("person:") && !question.more && question.items.length > 0 &&
  question.items.every(({ input }) => input !== undefined && input.length > 0)

/** Whom the grants of an answer are for. Managers have no person of their own: their answer is for everyone. */
export const audienceOf = (question: { readonly for: string }, everyone: true | undefined): string =>
  everyone === true || question.for === "managers" ? "everyone" : question.for

/** The objects the answer is about: the one the person chose, else each item object once. */
function objectsOf(question: StoredQuestion, given: Given): readonly (AskedObject | "every")[] {
  if (given.object !== undefined) {
    return [given.object]
  }
  const found: (AskedObject | "every")[] = []
  for (const { object } of question.items) {
    if (!found.some((other) => sameObject(other, object))) {
      found.push(object)
    }
  }
  return found
}

/** The grants of a claimed answer. Their ids follow from the question and its revision, so a repeat adds nothing. */
export function grantsOfAnswer(id: string, question: StoredQuestion, given: Given): readonly AnswerGrant[] {
  const lasts = given.answer === "no" ? "always" : given.answer
  const common = {
    contribution: question.caller.contribution,
    target: question.target,
    for: given.for,
    answer: given.answer === "no" ? "no" : "yes",
    lasts,
    by: given.by,
    at: given.at,
    ...(question.takesPart && { takesPart: question.takesPart }),
    ...(question.limit !== undefined && { limit: question.limit }),
    ...(question.reads && { reads: question.reads }),
    ...(question.sends && { sends: question.sends }),
  } as const
  // Never a one-time grant without its input.
  const parts = given.answer === "once"
    ? question.items.flatMap(({ object, input }) => (input === undefined ? [] : [{ object, input }]))
    : objectsOf(question, given).map((object) => ({ object }))
  return parts.map((part, index) => ({ ...common, ...part, id: `${id}#${question.revision}#${index}` }))
}

/** The decision line of a claimed answer. `what` names the question, so two answers never read as one line. */
export function decisionOfAnswer(id: string, question: StoredQuestion, given: Given) {
  return {
    area: question.key.area,
    plugin: question.key.plugin,
    by: given.by,
    what: `${given.answer} ${id}#${question.revision}`,
    target: question.target,
    objects: objectsOf(question, given).flatMap((object) => (object === "every" ? [] : [object])),
  }
}

/** The question after an object was renamed or removed; `undefined` when nothing is left to ask about. */
export function moveQuestion(
  question: StoredQuestion,
  from: AskedObject,
  to: AskedObject | undefined,
): StoredQuestion | "same" | undefined {
  const moved = (object: AskedObject | "every") => object !== "every" && sameObject(object, from)
  const chosen = question.given?.object
  const chosenMoved = chosen !== undefined && moved(chosen)
  if (!chosenMoved && !question.items.some(({ object }) => moved(object))) {
    return "same"
  }
  const items = question.items.flatMap((item) => {
    if (!moved(item.object)) {
      return [item]
    }
    return to === undefined ? [] : [{ ...item, object: to }]
  })
  const unique = items.filter((item, at) =>
    items.findIndex((other) => other.input === item.input && sameObject(other.object, item.object)) === at)
  if (unique.length === 0 || (chosenMoved && to === undefined)) {
    return
  }
  // A claimed answer keeps its revision: the ids of its grants follow from it.
  return question.given === undefined
    ? { ...question, items: unique, revision: question.revision + 1 }
    : { ...question, items: unique, ...(chosenMoved && to && { given: { ...question.given, object: to } }) }
}
