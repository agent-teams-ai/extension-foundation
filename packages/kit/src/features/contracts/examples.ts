import type { Json } from "@extension-foundation/core"
import type { Found } from "./types.ts"

const identifier = /^[A-Za-z_$][A-Za-z0-9_$]*$/u
const key = (name: string): string => identifier.test(name) ? name : JSON.stringify(name)

/** How the code names the export, and the import line that gives it that name. */
const reference = ([root = "", ...rest]: readonly string[], from: string): { readonly ref: string; readonly line: string } => {
  const taken = ["defineNeeds", "component"].includes(root)
  const local = root === "default" || !identifier.test(root) ? "contract" : taken ? `${root}Contract` : root
  const imported = root === local ? root : `${key(root)} as ${local}`
  const members = rest.map((name) => identifier.test(name) ? `.${name}` : `[${JSON.stringify(name)}]`).join("")
  return { ref: `${local}${members}`, line: `import { ${imported} } from ${JSON.stringify(from)}` }
}

const isRecord = (value: Json | undefined): value is { readonly [name: string]: Json } =>
  typeof value === "object" && value !== null && !Array.isArray(value)

const strings = (value: Json | undefined): readonly string[] =>
  Array.isArray(value) ? value.filter((entry) => typeof entry === "string") : []

/** `.on(...)` names an input field for each field of the object; the author puts their own names there. */
const on = (fields: readonly string[]): string => fields.length === 0 ? ""
  : `.on({ ${fields.map((field) => `${key(field)}: ${JSON.stringify(field)}`).join(", ")} })`

const plainValues: Readonly<Record<string, Json>> = { string: "", number: 0, integer: 0, boolean: false, array: [] }

/** A small value of the schema, to show where the limit goes. The author writes their own. */
const smallest = (schema: Json | undefined): Json => {
  if (!isRecord(schema)) return null
  if (schema["const"] !== undefined) return schema["const"]
  const { type, properties, anyOf } = schema
  const listed = schema["enum"]
  if (Array.isArray(listed)) return listed[0] ?? null
  if (Array.isArray(anyOf)) return smallest(anyOf[0])
  if (type !== "object") return typeof type === "string" ? plainValues[type] ?? null : null
  const fields = isRecord(properties) ? properties : {}
  return Object.fromEntries(strings(schema["required"]).map((name) => [name, smallest(fields[name])]))
}

const limit = (only: Json | undefined): string => !isRecord(only) || only["required"] !== true ? ""
  : `.with({ only: ${JSON.stringify(smallest(only["schema"]))} })`

const needs = (what: string): readonly string[] => [`export const needs = defineNeeds(${what})`]

const fieldValue = (field: string, ways: readonly string[]): string =>
  `${field}: ${JSON.stringify(field === "at" ? ways[0] ?? "before" : "My title")}`

const view = "view: () => import(\"./view.tsx\")"
const run = (name: string): string => `run: () => import("./${name}.ts")`

type Lines = (entry: Found, ref: string) => readonly string[]

const place: Lines = ({ fields = [], allow = [] }, ref) => {
  const given = fields.filter((field) => field !== "icon").map((field) => fieldValue(field, allow))
  return [`${ref}.add("my-item", { ${[...given, view].join(", ")} })`]
}

const item: Lines = ({ allow = [], placeKind }, ref) => {
  const changed = fieldValue(placeKind === "spot" ? "at" : "title", [])
  const lines = [
    ...(allow.includes("change") ? [`${ref}.change("my-change", { ${changed} })`] : []),
    ...(allow.includes("replace") ? [`${ref}.replace("my-view", { ${view} })`] : []),
  ]
  return lines.length > 0 ? lines : [`export const open = (input: Parameters<typeof ${ref}.link>[0]) => ${ref}.link(input)`]
}

const linesOf: Readonly<Record<Found["kind"], Lines>> = {
  place,
  item,
  operation: ({ allow = [], object }, ref) => [
    ...needs(`${ref}${on(strings(object))}`),
    ...allow.map((action) => `${ref}.${action}("my-${action}", { ${run(action)} })`),
  ],
  event: (_entry, ref) => [`${ref}.observe("my-observer", { ${run("observe")} })`],
  state: (_entry, ref) => needs(ref),
  capability: ({ object, only }, ref) => needs(`${ref}${limit(only)}${on(strings(isRecord(object) ? object["id"] : undefined))}`),
  component: (_entry, ref) => [`export const Drawn = component(${ref})`],
}

const coreImports: Partial<Record<Found["kind"], string>> = {
  operation: "import { defineNeeds } from \"@extension-foundation/core\"",
  state: "import { defineNeeds } from \"@extension-foundation/core\"",
  capability: "import { defineNeeds } from \"@extension-foundation/core\"",
  component: "import { component } from \"@extension-foundation/core/ui/react\"",
}

/** Code that compiles when the names that the author chooses are put in. */
export function exampleOf(entry: Found, from: string): string {
  const { ref, line } = reference(entry.path, from)
  const core = coreImports[entry.kind]
  return [...(core === undefined ? [] : [core]), line, ...linesOf[entry.kind](entry, ref)].join("\n")
}
