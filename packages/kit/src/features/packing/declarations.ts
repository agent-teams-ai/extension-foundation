import { canonicalJson, isExportName } from "@extension-foundation/core"
import type { Json, Manifest, ManifestItem, ManifestOperation, ManifestPlace, ManifestState, ManifestContractReference } from "@extension-foundation/core"
import { typeOf } from "./schema-type.ts"

/** A structured refusal for an owner reference that cannot be reproduced. */
export class ContractReferenceError extends Error {
  readonly code = "contract-reference-unavailable"
  readonly operation: string
  readonly dependency: string
  constructor(operation: string, dependency: string, message: string) {
    super(message)
    this.name = "ContractReferenceError"
    this.operation = operation
    this.dependency = dependency
  }
}

export interface Declaration {
  readonly name: string
  /** The JavaScript expression of the definition and its TypeScript type. */
  readonly value: string
  readonly type: string
}

const literalOf = (value: unknown): string => {
  const data: Json = JSON.parse(JSON.stringify(value))
  return canonicalJson(data)
}
const schema = (value: unknown): string => `$Type.Unsafe(${literalOf(value)})`

/** An object literal of code expressions; an absent value is left out. */
const object = (fields: Readonly<Record<string, string | undefined>>): string => {
  const written = Object.entries(fields).flatMap(([name, value]) => (value === undefined ? [] : [`${name}: ${value}`]))
  return `{ ${written.join(", ")} }`
}
const data = (value: unknown): string | undefined => (value === undefined ? undefined : literalOf(value))
const strings = (values: readonly string[]): string =>
  values.length === 0 ? "never" : values.map((value) => JSON.stringify(value)).join(" | ")

// The name is written into code, so it has to be one even when the manifest was not checked.
const nameOf = ({ id, exportName }: { readonly id: string; readonly exportName?: string }): string => {
  if (exportName === undefined || !isExportName(exportName)) {
    throw new Error(`"${id}" has no usable export name`)
  }
  return exportName
}

/** What a place and the item that copies it share. */
type Placed = Pick<ManifestPlace, "id" | "kind" | "input" | "at">

const kindOf = ({ id, kind, at }: Placed): { readonly kind: string; readonly fields: string } => {
  if (kind === "tab") {
    return { kind: "$core.tab", fields: "{ title: string; icon?: string }" }
  }
  if (kind === "menu-action") {
    return { kind: "$core.menuAction", fields: "{ title: string; icon?: string }" }
  }
  if (kind === "page") return { kind: "$core.page", fields: "{ title: string; icon?: string; path?: string }" }
  if (kind === "settings-section") return { kind: "$core.settingsSection", fields: "{ title: string }" }
  if (kind === "widget") return { kind: "$core.widget", fields: "{ title: string }" }
  if (kind === "panel") return { kind: "$core.panel", fields: "{ title: string; icon?: string }" }
  if (kind === "spot") {
    if (at === undefined) {
      throw new Error(`the spot "${id}" lists no "at"`)
    }
    return { kind: "$core.spot", fields: `{ at: ${strings(at)} }` }
  }
  throw new TypeError(`the place "${id}" is of the unknown kind "${kind}"`)
}

const pointOf = (place: Placed, renamedFrom?: readonly string[]): string =>
  `$core.definePoint(${JSON.stringify(place.id)}, ${object({
    kind: kindOf(place).kind, input: schema(place.input), at: data(place.at), renamedFrom: data(renamedFrom),
  })})`

const placeOf = (place: ManifestPlace): Declaration => ({
  name: nameOf(place),
  value: pointOf(place, place.renamedFrom),
  type: `$core.${place.kind === "menu-action" ? "ActionPlace" : "Place"}<${typeOf(place.input)}, ${kindOf(place).fields}>`,
})

// The item carries a copy of its place, which may belong to another plugin, so it needs no other package.
const itemOf = (item: ManifestItem): Declaration => {
  const { kind, input, at } = item
  const place: Placed = { id: item.place, kind, input, ...(at === undefined ? {} : { at }) }
  return {
    name: nameOf(item),
    value: `$core.defineItem(${pointOf(place)}, ${JSON.stringify(item.id)}, ${object({
      allow: literalOf(item.allow), renamedFrom: data(item.renamedFrom),
    })})`,
    type: `$core.Item<${typeOf(input)}, ${kindOf(place).fields}, ${strings(item.allow)}>`,
  }
}

const operationOf = (operation: ManifestOperation, imports: ReadonlyMap<string, string>, local: ReadonlyMap<string, string>): Declaration => {
  const { id, input, output, allow, object: touched, readOnly, long, raise, onWrapError, renamedFrom } = operation
  const fields = Array.isArray(touched) ? strings(touched) : "never"
  if (allow.length === 1 && allow[0] === "collect") {
    if (operation.uses.length !== 0 || (operation.contractReferences?.entries.length ?? 0) !== 0) {
      throw new ContractReferenceError(id, "", `collection "${id}" cannot carry operation dependencies`)
    }
    return { name: nameOf(operation), value: `$core.defineCollect(${JSON.stringify(id)}, ${object({ input: schema(input), output: schema(output), renamedFrom: data(renamedFrom) })})`,
      type: `$core.Collection<${typeOf(input)}, ${typeOf(output)}, ${JSON.stringify(id)}>` }
  }
  const references = operation.contractReferences?.entries ?? []
  const uses = operation.uses.map((use) => {
    const matching = references.filter((ref) => ref.id === use.id)
    if (use.id === "host/settings" && matching.length === 0) throw new ContractReferenceError(id, use.id,
      `operation "${id}" needs a safe public settings projection that is not supported yet`)
    if (matching.length !== 1) throw new ContractReferenceError(id, use.id, `operation "${id}" needs one owner reference for "${use.id}"`)
    const ref = matching[0]
    if (ref === undefined) throw new ContractReferenceError(id, use.id, `operation "${id}" cannot resolve "${use.id}"`)
    const base = "local" in ref ? local.get(ref.id) : referenceExpression(ref, imports)
    if (base === undefined) throw new ContractReferenceError(id, use.id, `operation "${id}" cannot resolve local "${use.id}"`)
    if (use.only !== undefined && ref.kind !== "capability") throw new ContractReferenceError(id, use.id, `operation "${id}" limits a non-capability "${use.id}"`)
    const binding = use.on === undefined ? base : `${base}.on(${literalOf(use.on)})`
    const options = object({ only: data(use.only), optional: data(use.optional), why: data(use.why) })
    const value = use.only === undefined && use.optional === undefined && use.why === undefined ? binding : `${binding}.with(${options})`
    const typeBase = `typeof ${base}`
    const boundType = use.on === undefined ? typeBase : `ReturnType<(${typeBase})["on"]>`
    const type = use.only === undefined ? boundType : `$WithOnly<${boundType}>`
    return { value, type }
  })
  if (references.some((ref) => !operation.uses.some((use) => use.id === ref.id))) throw new ContractReferenceError(id, "", `operation "${id}" has an unused owner reference`)
  return {
    name: nameOf(operation),
    value: `$core.defineOperation(${JSON.stringify(id)}, ${object({
      input: schema(input), output: schema(output), allow: literalOf(allow), object: data(touched),
      uses: uses.length === 0 ? undefined : `[${uses.map((use) => use.value).join(", ")}]`,
      readOnly: data(readOnly), long: data(long), raise: data(raise), onWrapError: data(onWrapError),
      renamedFrom: data(renamedFrom),
    })})`,
    type: `$core.Operation<${typeOf(input)}, ${typeOf(output)}, ${strings(allow)}, ${JSON.stringify(id)}, ${uses.length === 0 ? "never" : uses.map((use) => use.type).join(" | ")}, ${fields}>`,
  }
}

const eventOf = (event: Manifest["opens"]["events"][number]): Declaration => ({
  name: nameOf(event),
  value: `$core.defineEvent(${JSON.stringify(event.id)}, ${object({
    data: schema(event.data), object: data(event.object), renamedFrom: data(event.renamedFrom),
  })})`,
  type: `$core.Event<${typeOf(event.data)}>`,
})

const stateOf = (state: ManifestState): Declaration => {
  const key = state.key === undefined ? "void" : typeOf(state.key)
  return {
    name: nameOf(state),
    value: `$core.defineReadableState(${JSON.stringify(state.id)}, ${object({
      value: schema(state.value), initial: literalOf(state.initial), key: state.key === undefined ? undefined : schema(state.key),
    })})`,
    type: `$core.ReadableState<${key}, ${typeOf(state.value)}, ${JSON.stringify(state.id)}>`,
  }
}

const sorted = <T extends { readonly id: string }>(entries: readonly T[]): readonly T[] =>
  entries.toSorted((left, right) => (left.id < right.id ? -1 : left.id > right.id ? 1 : 0))

const referenceExpression = (ref: ManifestContractReference, imports: ReadonlyMap<string, string>): string => {
  const name = imports.get(ref.entry)
  if (name === undefined) throw new Error(`missing owner entry for "${ref.id}"`)
  return `${name}${ref.path.map((part) => `[${JSON.stringify(part)}]`).join("")}`
}

/** Dependencies must be initialized before the operations that use them. */
const orderedOperations = (operations: readonly ManifestOperation[]): readonly ManifestOperation[] => {
  const byId = new Map(operations.map((operation) => [operation.id, operation] as const))
  const active = new Set<string>(), done = new Set<string>(), ordered: ManifestOperation[] = []
  const visit = (operation: ManifestOperation): void => {
    if (done.has(operation.id)) return
    if (active.has(operation.id)) throw new ContractReferenceError(operation.id, operation.id, `local operation cycle at "${operation.id}"`)
    active.add(operation.id)
    for (const reference of operation.contractReferences?.entries ?? []) if ("local" in reference) {
      const dependency = byId.get(reference.id)
      if (dependency === undefined) throw new ContractReferenceError(operation.id, reference.id, `missing local operation "${reference.id}"`)
      visit(dependency)
    }
    active.delete(operation.id)
    done.add(operation.id)
    ordered.push(operation)
  }
  for (const operation of sorted(operations)) visit(operation)
  return ordered
}

/** One export for each opened definition and each state that others may read. */
export const declarationsOf = (manifest: Manifest, imports: ReadonlyMap<string, string>): readonly Declaration[] => {
  const { places, items, operations, events } = manifest.opens
  const local = new Map(operations.map((operation) => [operation.id, nameOf(operation)] as const))
  const exports = [
    ...sorted(places).map(placeOf),
    ...sorted(items).map(itemOf),
    ...orderedOperations(operations).map((operation) => operationOf(operation, imports, local)),
    ...sorted(events).map(eventOf),
    ...sorted(manifest.state.filter((state) => state.allow.includes("read"))).map(stateOf),
  ]
  const names = new Set<string>()
  for (const { name } of exports) {
    if (names.has(name)) {
      throw new Error(`two definitions of "${manifest.id}" are exported as "${name}"`)
    }
    names.add(name)
  }
  return exports
}
