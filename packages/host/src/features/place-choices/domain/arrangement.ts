import type { Json } from "@extension-foundation/core"
export interface Arrangement { readonly hidden: readonly string[]; readonly order: readonly string[] }
export interface Places { readonly [place: string]: Arrangement }
const object = (value: unknown): value is Readonly<Record<string, unknown>> => typeof value === "object" && value !== null && !Array.isArray(value)
const ids = (value: unknown): value is readonly string[] => Array.isArray(value) && value.length <= 200 && value.every((id: unknown) => typeof id === "string" && id.length > 0 && id.length <= 512) && new Set(value).size === value.length
export const arrangement = (value: unknown): value is Arrangement => object(value) && Object.keys(value).length === 2 && ids(value.hidden) && ids(value.order)
export const parsePlaces = (value: Json): Places | undefined => {
  if (!object(value) || Object.keys(value).length > 200) {return undefined}
  const entries = Object.entries(value)
  if (!entries.every(([place, row]) => place.length > 0 && place.length <= 512 && arrangement(row))) {return undefined}
  const parsed: [string, Arrangement][] = []
  for (const [place, row] of entries) {
    if (!arrangement(row)) {return undefined}
    parsed.push([place, row])
  }
  return Object.fromEntries(parsed)
}
export const recordKey = (area: string, person: string): string => [area, person].map((part) => `${encodeURIComponent(part)}/`).join("")
