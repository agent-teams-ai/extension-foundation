import type { Rights } from "../contracts/rights.ts"

/** The ready rules of an application with one owner: the person `personId`, and agents working for that person. */
export function oneOwner(personId: string): Rights {
  const owner = Object.freeze({ kind: "person" as const, id: personId })
  return Object.freeze({
    revision: () => 0,
    may: async ({ kind, id, for: person }, _area, questions) => {
      const own = (kind === "person" && id === personId) || (kind === "agent" && person === personId)
      return questions.map(() => own)
    },
    containers: async () => [],
    background: async () => owner,
  } satisfies Rights)
}
