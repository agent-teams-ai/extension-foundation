import type { Json, ManifestAction } from "../manifest/index.ts";
import { described, frozenCopy, isDescribed } from "./descriptors.ts";
import type { DescribedContribution, DescribedUse, DescribedView, Load } from "./descriptors.ts";

export type Options = Readonly<Record<string, unknown>>

export interface Parts {
  readonly action: ManifestAction; readonly target: string; readonly name: string
  readonly fields?: Options; readonly uses?: readonly DescribedUse[]; readonly refs?: readonly unknown[]
  readonly load?: unknown; readonly view?: unknown; readonly input?: unknown
}

const isJson = (value: unknown): value is Json => {
  if (value === null || ["boolean", "number", "string"].includes(typeof value)) {
    return true
  }
  if (Array.isArray(value)) {
    return value.every(isJson)
  }
  if (typeof value !== "object") {
    return false
  }
  const prototype: unknown = Object.getPrototypeOf(value)
  return (prototype === Object.prototype || prototype === null) && Object.values(value).every(isJson)
}

const jsonFields = (options: Options): { readonly [name: string]: Json } => {
  const fields = Object.entries(options).filter(([, value]) => value !== undefined).map(([name, value]): [string, Json] => {
    if (!isJson(value)) {
      throw new TypeError(`field "${name}" is not JSON data`)
    }
    return [name, frozenCopy(value)]
  })
  return Object.freeze(Object.fromEntries(fields))
}

const isLoad = (value: unknown): value is Load<unknown> => typeof value === "function"

const isStyles = (value: unknown): value is DescribedView["styles"] => value === "shared" || value === "own" || value === "frame"

/** Component definitions are declarations; no loader or component code is evaluated. */
const componentsOf = (value: unknown): readonly string[] | undefined => {
  if (value === undefined) {return undefined}
  if (!Array.isArray(value)) {throw new TypeError("view components expects an array of component definitions")}
  const names = value.map((component: unknown) => {
    if (typeof component !== "object" || component === null || !("kind" in component) || typeof component.kind !== "string") {
      throw new TypeError("view components expects component definitions with a kind")
    }
    return component.kind
  })
  return names.length === 0 ? undefined : Object.freeze(names.toSorted())
}

const viewOf = (view: unknown): DescribedView => {
  if (isLoad(view)) {
    return Object.freeze({ load: view, styles: "shared" as const })
  }
  const load = typeof view === "object" && view !== null && "load" in view ? view.load : undefined
  const styles = typeof view === "object" && view !== null && "styles" in view ? view.styles : "shared"
  if (!isLoad(load) || !isStyles(styles)) {
    throw new TypeError("view expects a file loader, or one with styles")
  }
  const components = componentsOf(typeof view === "object" && view !== null && "components" in view ? view.components : undefined)
  return Object.freeze({ load, styles, ...(components === undefined ? {} : { components }) })
}

const viewsOf = (view: unknown): readonly DescribedView[] => {
  const list: readonly unknown[] = Array.isArray(view) ? view : [view]
  if (list.length === 0) {
    throw new TypeError("view expects at least one file loader")
  }
  return Object.freeze(list.map(viewOf))
}

const inputOf = (input: unknown): { readonly [field: string]: string } => {
  const entries = Object.entries(input ?? {}).map(([field, from]): [string, string] => {
    if (typeof from !== "string") {
      throw new TypeError(`input "${field}" expects a field name`)
    }
    return [field, from]
  })
  return Object.freeze(Object.fromEntries(entries))
}

export function contribution(parts: Parts): DescribedContribution {
  const { action, target, name, fields, uses, refs, load, view, input } = parts
  if (name === "" || name.includes("/") || name.includes(".")) {
    throw new TypeError(`contribution name "${name}" must not be empty or contain "/" or "."`)
  }
  if (load !== undefined && !isLoad(load)) {
    throw new TypeError("run expects a file loader")
  }
  return described<DescribedContribution>({
    kind: "contribution", action, target, name,
    fields: jsonFields(fields ?? {}),
    uses: Object.freeze([...(uses ?? [])]),
    refs: Object.freeze((refs ?? []).filter(isDescribed)),
    ...(load === undefined ? {} : { load }),
    ...(view === undefined ? {} : { views: viewsOf(view) }),
    ...(input === undefined ? {} : { input: inputOf(input) }),
  })
}
