import type { Problem } from "../manifest/index.ts"

export type ProblemCode =
  | "not-exported" | "duplicate-id" | "foreign-name" | "action-not-allowed" | "unknown-loader"
  | "schema-not-allowed" | "settings-projection-unsupported" | "need-without-object" | "open-capability" | "bad-export-name" | "duplicate-export" | "step-not-allowed"

const fixOf = (code: ProblemCode): string => {
  switch (code) {
    case "not-exported": return "export the definition from contract.ts or state.ts; register settings in definePlugin"
    case "duplicate-id": return "define every ID once and use that object everywhere"
    case "foreign-name": return "start the name with the ID of this plugin"
    case "action-not-allowed": return "remove the contribution, or ask the owner to add the action to allow"
    case "unknown-loader": return "load a file of the plugin with a plain dynamic import"
    case "schema-not-allowed": return "describe the data with the keywords that a manifest allows"
    case "settings-projection-unsupported": return "publish only exact safe structural types, without literals or value-bearing annotations"
    case "need-without-object": return "add .on(...) to the need"
    case "open-capability": return "limit the need with .with({ only })"
    case "bad-export-name": return "export it under a plain name: letters, digits and _, not a reserved word"
    case "duplicate-export": return "give the exports of contract.ts and state.ts different names"
    case "step-not-allowed": return "remove steps: such a state starts from initial in every session"
  }
}

export const problem = (code: ProblemCode, at: string, message: string): Problem =>
  ({ code, at, message, fix: fixOf(code) })

const compare = (left: string, right: string): number => (left < right ? -1 : left > right ? 1 : 0)

/** Sorted by place, then code; a problem that is found twice is one problem. */
export const sortProblems = (problems: readonly Problem[]): readonly Problem[] => {
  const unique = new Map(problems.map((found) => [JSON.stringify([found.at, found.code, found.message]), found]))
  return [...unique.values()].toSorted((left, right) => compare(left.at, right.at) || compare(left.code, right.code) || compare(left.message, right.message))
}

/** Full IDs are compared by code units, never by locale. */
export const byId = <T extends { readonly id: string }>(items: readonly T[]): readonly T[] =>
  items.toSorted((left, right) => compare(left.id, right.id))

export const sorted = (values: Iterable<string>): readonly string[] => [...new Set(values)].toSorted(compare)
