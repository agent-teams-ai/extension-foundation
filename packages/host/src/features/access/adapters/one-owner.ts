import type { Subject } from "../domain/covers.ts"
import type { Rights } from "../application/ports/rights.ts"

/** The ready rules of an application with one owner: the owner, and agents working for the owner. */
export function oneOwner(owner: Subject): Rights {
  const isOwner = ({ kind, id, for: person }: Subject): boolean =>
    (kind === "person" && id === owner.id) || (kind === "agent" && person === owner.id)
  return Object.freeze({
    may: async (subject, _area, questions) => questions.map(() => isOwner(subject)),
    containers: async () => [],
    background: async () => owner,
  } satisfies Rights)
}
