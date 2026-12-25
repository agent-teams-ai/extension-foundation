import { canonicalJson } from "@extension-foundation/core"
import type { Json, Manifest, ManifestItem, ManifestOperation, ManifestPlace, ManifestState } from "@extension-foundation/core"
import { exportName } from "./names.ts"
import { typeOf } from "./schema-type.ts"

export interface Declaration {
  readonly name: string
  /** The JavaScript expression of the definition and its TypeScript type. */
  readonly value: string
  readonly type: string
}
export interface Import {
  readonly alias: string
  readonly from: string
  readonly range: string
}
export interface Declarations {
  readonly imports: readonly Import[]
  readonly exports: readonly Declaration[]
}

const literalOf = (value: unknown): string => {
  const data: Json = JSON.parse(JSON.stringify(value))
  return canonicalJson(data)
}
const schema = (value: unknown): string => `Type.Unsafe(${literalOf(value)})`

/** An object literal of code expressions; an absent value is left out. */
const object = (fields: Readonly<Record<string, string | undefined>>): string => {
  const written = Object.entries(fields).flatMap(([name, value]) => (value === undefined ? [] : [`${name}: ${value}`]))
  return `{ ${written.join(", ")} }`
}
const data = (value: unknown): string | undefined => (value === undefined ? undefined : literalOf(value))
const strings = (values: readonly string[]): string =>
  values.length === 0 ? "never" : values.map((value) => JSON.stringify(value)).join(" | ")

const spotFields = (place: ManifestPlace): { readonly at: readonly string[]; readonly fields: string } => {
  const at: unknown = "at" in place ? place.at : undefined
  if (!Array.isArray(at) || at.length === 0 || !at.every((entry) => typeof entry === "string")) {
    throw new Error(`the spot "${place.id}" lists no "at"`)
  }
  return { at, fields: `{ at: ${strings(at)} }` }
}

const kindOf = (place: ManifestPlace): { readonly kind: string; readonly fields: string; readonly at?: string } => {
  if (place.kind === "tab") {
    return { kind: "core.tab", fields: "{ title: string; icon?: string }" }
  }
  if (place.kind === "menu-action") {
    return { kind: "core.menuAction", fields: "{ title: string }" }
  }
  if (place.kind === "spot") {
    const { at, fields } = spotFields(place)
    return { kind: "core.spot", fields, at: literalOf(at) }
  }
  throw new Error(`the place "${place.id}" is of the unknown kind "${place.kind}"`)
}

const placeOf = (place: ManifestPlace): Declaration => {
  const { kind, fields, at } = kindOf(place)
  return {
    name: exportName(place.id),
    value: `core.definePoint(${JSON.stringify(place.id)}, ${object({
      kind, input: schema(place.input), at, renamedFrom: data(place.renamedFrom),
    })})`,
    type: `core.Place<${typeOf(place.input)}, ${fields}>`,
  }
}

/** The place of an item: one of this plugin, or one that the contract package of another plugin declares. */
const placeReference = (manifest: Manifest, item: ManifestItem, contractOf: (plugin: string) => string) => {
  const own = manifest.opens.places.find((place) => place.id === item.place)
  if (own !== undefined) {
    return { reference: exportName(own.id), typeOfPlace: `typeof ${exportName(own.id)}` }
  }
  const plugin = item.place.split("/").slice(0, 2).join("/")
  const needed = manifest.requires.find((entry) => entry.plugin === plugin)
  if (needed === undefined) {
    throw new Error(`the item "${item.id}" is on "${item.place}", which no required plugin opens`)
  }
  const alias = `$${plugin.replaceAll(/[^a-z0-9]/gu, "_")}`
  const imported: Import = { alias, from: contractOf(plugin), range: needed.range }
  return { reference: `${alias}.${exportName(item.place)}`, typeOfPlace: `typeof ${alias}.${exportName(item.place)}`, imported }
}

const itemOf = (item: ManifestItem, place: ReturnType<typeof placeReference>): Declaration => {
  const part = (name: "input" | "fields"): string => `NonNullable<(${place.typeOfPlace})[${JSON.stringify(name)}]>`
  return {
    name: exportName(item.id),
    value: `core.defineItem(${place.reference}, ${JSON.stringify(item.id)}, ${object({
      allow: literalOf(item.allow), renamedFrom: data(item.renamedFrom),
    })})`,
    type: `core.Item<${part("input")}, ${part("fields")}, ${strings(item.allow)}>`,
  }
}

const operationOf = (operation: ManifestOperation): Declaration => {
  const { id, input, output, allow, object: touched, readOnly, long, raise, onWrapError, renamedFrom } = operation
  const fields = Array.isArray(touched) ? strings(touched) : "never"
  return {
    name: exportName(id),
    value: `core.defineOperation(${JSON.stringify(id)}, ${object({
      input: schema(input), output: schema(output), allow: literalOf(allow), object: data(touched),
      readOnly: data(readOnly), long: data(long), raise: data(raise), onWrapError: data(onWrapError),
      renamedFrom: data(renamedFrom),
    })})`,
    type: `core.Operation<${typeOf(input)}, ${typeOf(output)}, ${strings(allow)}, ${JSON.stringify(id)}, never, ${fields}>`,
  }
}

const eventOf = (event: Manifest["opens"]["events"][number]): Declaration => ({
  name: exportName(event.id),
  value: `core.defineEvent(${JSON.stringify(event.id)}, ${object({
    data: schema(event.data), object: data(event.object), renamedFrom: data(event.renamedFrom),
  })})`,
  type: `core.Event<${typeOf(event.data)}>`,
})

const stateOf = (state: ManifestState): Declaration => {
  const key = state.key === undefined ? "void" : typeOf(state.key)
  return {
    name: exportName(state.id),
    value: `core.defineReadableState(${JSON.stringify(state.id)}, ${object({
      value: schema(state.value), key: state.key === undefined ? undefined : schema(state.key),
    })})`,
    type: `core.ReadableState<${key}, ${typeOf(state.value)}, ${JSON.stringify(state.id)}>`,
  }
}

const sorted = <T extends { readonly id: string }>(entries: readonly T[]): readonly T[] =>
  entries.toSorted((left, right) => (left.id < right.id ? -1 : left.id > right.id ? 1 : 0))

/** One export for each opened definition and each state that others may read. */
export const declarationsOf = (manifest: Manifest, contractOf: (plugin: string) => string): Declarations => {
  const { places, items, operations, events } = manifest.opens
  const imports = new Map<string, Import>()
  const itemDeclarations = sorted(items).map((item) => {
    const place = placeReference(manifest, item, contractOf)
    if (place.imported !== undefined) {
      imports.set(place.imported.alias, place.imported)
    }
    return itemOf(item, place)
  })
  // Places come first: an item of this plugin refers to the constant of its place.
  const exports = [
    ...sorted(places).map(placeOf),
    ...itemDeclarations,
    ...sorted(operations).map(operationOf),
    ...sorted(events).map(eventOf),
    ...sorted(manifest.state.filter((state) => state.allow.includes("read"))).map(stateOf),
  ]
  const names = new Set<string>()
  for (const { name } of exports) {
    if (names.has(name)) {
      throw new Error(`two definitions of "${manifest.id}" would be exported as "${name}"`)
    }
    names.add(name)
  }
  return { imports: [...imports.values()].toSorted((left, right) => (left.alias < right.alias ? -1 : 1)), exports }
}
