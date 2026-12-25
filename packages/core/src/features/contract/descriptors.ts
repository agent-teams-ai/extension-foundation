import type { Json, ManifestAction, NeedUse } from "../manifest/index.ts";
import type { Logic } from "./plugin.ts";
import type { Settings } from "./settings.ts";

export type Load<T> = () => Promise<T>
export interface Described { readonly kind: "capability" | "use" | "needs" | "object" | "place" | "item" | "operation" | "event" | "state" | "settings" | "setting" | "secret" | "logic" | "contribution" | "plugin" }
export interface DescribedView { readonly load: () => Promise<unknown>; readonly styles: "shared" | "own" | "frame" }
export interface DescribedContribution extends Described {
  readonly kind: "contribution"; readonly action: ManifestAction; readonly target: string; readonly name: string
  readonly fields: { readonly [name: string]: Json }; readonly uses: readonly DescribedUse[]
  readonly load?: () => Promise<unknown>; readonly views?: readonly DescribedView[]; readonly input?: { readonly [field: string]: string }
}
export interface DescribedUse extends Described { readonly kind: "use"; readonly of: Described; readonly use: NeedUse }
export interface Plugin extends Described { readonly kind: "plugin"; readonly id: string; readonly logic?: Logic; readonly settings?: Settings<unknown>; readonly contributes: readonly DescribedContribution[] }
export interface DescribedNeeds extends Described { readonly kind: "needs"; readonly uses: readonly NeedUse[]; readonly of: readonly Described[] }

// Two copies of the package in one process must recognize each other's objects.
const mark = Symbol.for("extension-foundation.described")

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
    with: (options: UseOptions) => useOf(source, withOptions(use, options)),
  })
}

export interface UseOptions { readonly optional?: boolean; readonly why?: string }

export function withOptions(use: NeedUse, { optional, why }: UseOptions): NeedUse {
  return { ...use, ...(optional === true ? { optional } : {}), ...(why === undefined ? {} : { why }) }
}

const isUse = (value: Described): value is DescribedUse => value.kind === "use"

/** A capability or an operation without `on` is a use with the ID alone. */
export function toUse(source: unknown): DescribedUse {
  if (!isDescribed(source)) {
    throw new TypeError("expected a described capability, use or operation")
  }
  return isUse(source) ? source : useOf(source, { id: idOf(source) })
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
