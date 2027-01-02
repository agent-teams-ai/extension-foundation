import type { Json, ManifestAction, NeedUse } from "../manifest/index.ts";
import type { Logic } from "./plugin.ts";
import type { Settings } from "./settings.ts";

export type Load<T> = () => Promise<T>
export interface Described { readonly kind: "capability" | "use" | "needs" | "object" | "place" | "item" | "operation" | "event" | "state" | "settings" | "settings-contract" | "setting" | "secret" | "logic" | "contribution" | "plugin" | "step" }
export interface DescribedView { readonly load: () => Promise<unknown>; readonly styles: "shared" | "own" | "frame"; readonly components?: readonly string[] }
export interface DescribedContribution extends Described {
  readonly kind: "contribution"; readonly action: ManifestAction; readonly target: string; readonly name: string
  readonly fields: { readonly [name: string]: Json }; readonly uses: readonly DescribedUse[]
  /** The definitions that the contribution refers to: its target first, then the item of an `add`. */
  readonly refs: readonly Described[]
  readonly load?: () => Promise<unknown>; readonly views?: readonly DescribedView[]; readonly input?: { readonly [field: string]: string }
}
export interface DescribedUse extends Described { readonly kind: "use"; readonly of: Described; readonly use: NeedUse }
export interface Plugin extends Described { readonly kind: "plugin"; readonly id: string; readonly logic?: Logic; readonly settings?: Settings<unknown>; readonly contributes: readonly DescribedContribution[] }
export interface DescribedNeeds extends Described { readonly kind: "needs"; readonly uses: readonly NeedUse[]; readonly of: readonly Described[] }

// Two copies of the package in one process must recognize each other's objects.
const mark = Symbol.for("extension-foundation.described")

// A symbol: the manifest keeps the schema as JSON, which does not see the mark.
const listedMark = Symbol.for("extension-foundation.listed")

export function markListed<T extends object>(schema: T): T {
  return Object.defineProperty(schema, listedMark, { value: true })
}

/** Whether a schema was made with `listed(...)`: a list of the same shape made by hand is not one. */
export function isListed(schema: unknown): boolean {
  return typeof schema === "object" && schema !== null && Object.getOwnPropertyDescriptor(schema, listedMark)?.value === true
}

export function described<T>(value: object): T {
  Object.defineProperty(value, mark, { value: true })
  return Object.freeze(value) as T
}

export function isDescribed(value: unknown): value is Described {
  return typeof value === "object" && value !== null && Object.getOwnPropertyDescriptor(value, mark)?.value === true
}

/** A frozen copy of JSON data, so that a later change of the caller's value does not reach a description. */
export function frozenCopy<T>(value: T): T {
  return copy(value) as T
}

const copy = (value: unknown): unknown => {
  if (Array.isArray(value)) {
    return Object.freeze(value.map(copy))
  }
  if (typeof value !== "object" || value === null) {
    return value
  }
  const prototype: unknown = Object.getPrototypeOf(value)
  if (prototype !== Object.prototype && prototype !== null) {
    throw new TypeError("expected JSON data: a plain object, an array or a primitive")
  }
  return Object.freeze(Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, copy(entry)])))
}

export function idOf(source: unknown): string {
  if (!isDescribed(source) || !("id" in source) || typeof source.id !== "string") {
    throw new TypeError("expected a described object with an id")
  }
  return source.id
}

export function useOf(source: Described, use: NeedUse): DescribedUse {
  return described<DescribedUse>({
    kind: "use", of: source, use: frozenCopy(use),
    on: (bind: NonNullable<NeedUse["on"]>) => useOf(source, { ...use, on: bind }),
    with: (options: LimitedOptions) => useOf(source, withOptions(use, options)),
  })
}

export interface UseOptions { readonly optional?: boolean; readonly why?: string }
/** `only` is typed by the capability that declares a limit. */
export interface LimitedOptions extends UseOptions { readonly only?: unknown }

export function withOptions(use: NeedUse, { optional, why, only }: LimitedOptions): NeedUse {
  return {
    ...use,
    ...(optional === true ? { optional } : {}),
    ...(why === undefined ? {} : { why }),
    ...(only === undefined ? {} : { only: frozenCopy(only as Json) }),
  }
}

const isUse = (value: Described): value is DescribedUse => value.kind === "use"

/** A capability or an operation without `on` is a use with the ID alone. */
export function toUse(source: unknown): DescribedUse {
  if (!isDescribed(source)) {
    throw new TypeError("expected a described capability, use or operation")
  }
  if (isUse(source)) {
    return source
  }
  // The settings of a plugin have no ID of their own: every plugin needs them under one name.
  return useOf(source, { id: (source.kind === "settings" || source.kind === "settings-contract") ? "host/settings" : idOf(source) })
}

const isNeeds = (value: unknown): value is DescribedNeeds => isDescribed(value) && value.kind === "needs"

export function usesOf(needs: unknown): readonly DescribedUse[] {
  if (needs === undefined) {
    return []
  }
  if (!isNeeds(needs)) {
    throw new TypeError("uses expects the result of defineNeeds")
  }
  return needs.uses.map((use, index) => {
    const source = needs.of.at(index)
    if (source === undefined) {
      throw new TypeError("uses expects the result of defineNeeds")
    }
    return useOf(source, use)
  })
}
