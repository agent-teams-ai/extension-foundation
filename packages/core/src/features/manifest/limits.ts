import type { Json, Manifest, Problem } from "./types.ts"
import { schemaWords } from "./schema-words.ts"

// A web standard of every runtime, declared here: this package compiles without page or Node types.
declare const TextEncoder: new () => { encode(text: string): Uint8Array }

export const manifestLimits = Object.freeze({
  bytes: 256 * 1024, documentDepth: 32,
  schemaBytes: 32 * 1024, schemaDepth: 16, schemaNodes: 2000,
  contributes: 500, opens: 500, needs: 200, state: 200, steps: 100, settings: 50, files: 2000,
  renamedFrom: 8, id: 200, title: 200, why: 500,
  // What a refusal reports: the first problems are enough to act on.
  shapeProblems: 8, problems: 100,
})

export const problem = (code: string, at: string, message: string, fix: string): Problem => ({ code, at, message, fix })

export const pointer = (at: string, key: string | number): string =>
  `${at}/${String(key).replaceAll("~", "~0").replaceAll("/", "~1")}`

export const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

/** Without recursion: the document is not yet known to be shallow. */
export function tooDeep(document: unknown): boolean {
  const pending: [unknown, number][] = [[document, 1]]
  for (let next = pending.pop(); next !== undefined; next = pending.pop()) {
    const [value, depth] = next
    if (typeof value !== "object" || value === null) {
      continue
    }
    if (depth > manifestLimits.documentDepth) {
      return true
    }
    for (const child of Object.values(value)) {
      pending.push([child, depth + 1])
    }
  }
  return false
}

const textOrNumber = (value: unknown): boolean =>
  typeof value === "string" ? value.isWellFormed() : typeof value !== "number" || Number.isFinite(value)

/** JSON that has no canonical form: broken Unicode in a text or a key, or a number out of range. Depth is bounded before. */
export function notCanonical(value: unknown, at: string): Problem[] {
  const refusal = (here: string): Problem =>
    problem("bad-shape", here, "a text that is not Unicode or a number that is not finite", "write valid text and finite numbers")
  if (typeof value !== "object" || value === null) {
    return textOrNumber(value) ? [] : [refusal(at)]
  }
  return Object.entries(value).flatMap(([key, child]) => {
    const here = pointer(at, key)
    return key.isWellFormed() ? notCanonical(child, here) : [refusal(at)]
  })
}

const exceeded = (at: string, what: string, limit: number): Problem =>
  problem("limit-exceeded", at, `more than ${limit} ${what}`, `keep at most ${limit} ${what}`)

const count = (at: string, size: number, limit: number): Problem[] => (size > limit ? [exceeded(at, "entries", limit)] : [])
const length = (at: string, text: string | undefined, limit: number): Problem[] =>
  text !== undefined && text.length > limit ? [exceeded(at, "characters", limit)] : []
const id = (at: string, text: string): Problem[] => length(at, text, manifestLimits.id)

type Uses = Manifest["contributes"][number]["uses"]
const uses = (at: string, list: Uses): Problem[] => list.flatMap((use, index) => [
  ...id(`${at}/${index}/id`, use.id), ...length(`${at}/${index}/why`, use.why, manifestLimits.why),
])
const named = (at: string, list: readonly { readonly id: string; readonly renamedFrom?: readonly string[] }[]): Problem[] =>
  list.flatMap((entry, index) => {
    const old = entry.renamedFrom ?? []
    return [
      ...id(`${at}/${index}/id`, entry.id),
      ...count(`${at}/${index}/renamedFrom`, old.length, manifestLimits.renamedFrom),
      ...old.flatMap((name, position) => id(`${at}/${index}/renamedFrom/${position}`, name)),
    ]
  })

const openLists = ({ opens }: Manifest) => [
  { at: "/opens/places", entries: opens.places }, { at: "/opens/items", entries: opens.items },
  { at: "/opens/operations", entries: opens.operations }, { at: "/opens/events", entries: opens.events },
]

const listCounts = (manifest: Manifest): Problem[] => [
  ...count("/contributes", manifest.contributes.length, manifestLimits.contributes),
  ...count("/needs", manifest.needs.length, manifestLimits.needs),
  ...count("/state", manifest.state.length, manifestLimits.state),
  ...manifest.state.flatMap((state, index) => count(`/state/${index}/steps`, state.steps?.length ?? 0, manifestLimits.steps)),
  ...count("/settings", manifest.settings.length, manifestLimits.settings),
  ...count("/files", manifest.files.length, manifestLimits.files),
  ...count("/opens", openLists(manifest).reduce((total, list) => total + list.entries.length, 0), manifestLimits.opens),
]

const textLengths = (manifest: Manifest): Problem[] => [
  ...id("/id", manifest.id),
  ...length("/title", manifest.title, manifestLimits.title),
  ...manifest.settings.flatMap((setting, index) => length(`/settings/${index}/title`, setting.title, manifestLimits.title)),
  ...manifest.contributes.flatMap((entry, index) => [
    ...id(`/contributes/${index}/id`, entry.id),
    ...id(`/contributes/${index}/target`, entry.target),
    ...uses(`/contributes/${index}/uses`, entry.uses),
  ]),
  ...manifest.needs.flatMap((need, index) => id(`/needs/${index}/id`, need.id)),
  ...manifest.requires.flatMap((entry, index) => [
    ...id(`/requires/${index}/plugin`, entry.plugin),
    ...entry.contributions.flatMap((name, position) => id(`/requires/${index}/contributions/${position}`, name)),
  ]),
  ...openLists(manifest).flatMap(({ at, entries }) => named(at, entries)),
  ...manifest.opens.operations.flatMap((operation, index) => uses(`/opens/operations/${index}/uses`, operation.uses)),
  ...named("/state", manifest.state),
]

export const namedLists = (manifest: Manifest) => [...openLists(manifest), { at: "/state", entries: manifest.state }]

export const sizeProblems = (manifest: Manifest): Problem[] => [...listCounts(manifest), ...textLengths(manifest)]

const forbiddenWord = (at: string): Problem =>
  problem("schema-not-allowed", at, "not allowed in a schema", `use only: ${schemaWords.join(", ")}`)

const types = new Set<unknown>(["object", "array", "string", "number", "integer", "boolean", "null"])
const isText = (value: unknown): boolean => typeof value === "string"
const isNumber = (value: unknown): boolean => typeof value === "number"
const isSize = (value: unknown): boolean => typeof value === "number" && Number.isInteger(value) && value >= 0
const isList = (value: unknown): boolean => Array.isArray(value)
const isBranches = (value: unknown): boolean => Array.isArray(value) && value.length > 0

/** What the value of each keyword must be. A validator skips a keyword it cannot read, and then accepts anything. */
const kinds = new Map<string, (value: unknown) => boolean>([
  ["type", (value) => types.has(value)],
  ["required", (value) => Array.isArray(value) && value.every(isText)],
  ["properties", isRecord],
  ["additionalProperties", (value) => typeof value === "boolean" || isRecord(value)],
  ["items", isRecord], ["enum", isList], ["examples", isList], ["anyOf", isBranches], ["allOf", isBranches],
  ["minimum", isNumber], ["maximum", isNumber], ["exclusiveMinimum", isNumber], ["exclusiveMaximum", isNumber],
  ["multipleOf", (value) => typeof value === "number" && value > 0],
  ["minLength", isSize], ["maxLength", isSize], ["minItems", isSize], ["maxItems", isSize],
  ["title", isText], ["description", isText],
])
const allowed = (key: string, value: unknown): boolean => schemaWords.includes(key) && (kinds.get(key)?.(value) ?? true)

/** The subschemas of one schema, or the places where its form is not allowed. */
function children(schema: Readonly<Record<string, unknown>>, at: string): { found: [unknown, string][]; refused: string[] } {
  const found: [unknown, string][] = []
  const refused: string[] = []
  for (const [key, value] of Object.entries(schema)) {
    const here = pointer(at, key)
    if (!allowed(key, value)) {
      refused.push(here)
    } else if (key === "items" || (key === "additionalProperties" && isRecord(value))) {
      found.push([value, here])
    } else if (key === "properties" && isRecord(value)) {
      for (const [name, child] of Object.entries(value)) {
        found.push([child, pointer(here, name)])
      }
    } else if ((key === "anyOf" || key === "allOf") && Array.isArray(value)) {
      value.forEach((child, index) => found.push([child, pointer(here, index)]))
    }
  }
  return { found, refused }
}

/** Depth and nodes count schemas, not JSON values. The document depth is already bounded. */
export function schemaProblems(schema: Json, at: string): Problem[] {
  if (new TextEncoder().encode(JSON.stringify(schema)).byteLength > manifestLimits.schemaBytes) {
    return [exceeded(at, "bytes in a schema", manifestLimits.schemaBytes)]
  }
  const problems: Problem[] = []
  let nodes = 0
  let deepest = 0
  const visit = (value: unknown, here: string, depth: number): void => {
    if (!isRecord(value)) {
      problems.push(forbiddenWord(here))
      return
    }
    nodes += 1
    deepest = Math.max(deepest, depth)
    const { found, refused } = children(value, here)
    for (const place of refused) {
      problems.push(forbiddenWord(place))
    }
    for (const [child, place] of found) {
      visit(child, place, depth + 1)
    }
  }
  visit(schema, at, 1)
  if (deepest > manifestLimits.schemaDepth) {
    problems.push(exceeded(at, "nested schemas", manifestLimits.schemaDepth))
  }
  if (nodes > manifestLimits.schemaNodes) {
    problems.push(exceeded(at, "schema nodes", manifestLimits.schemaNodes))
  }
  return problems
}
