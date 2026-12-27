import { createHash } from "node:crypto"
import { stdout } from "node:process"
import { describeCapability, isDescribed } from "@extension-foundation/core"
import type { AnyCap, DescribedCapability } from "@extension-foundation/core"

const capability = (value: unknown): value is AnyCap => isDescribed(value) && value.kind === "capability"
const event = (value: unknown): value is { readonly kind: "event"; readonly id: string; readonly data: object } =>
  isDescribed(value) && value.kind === "event" && "id" in value && typeof value.id === "string" && "data" in value && typeof value.data === "object" && value.data !== null
const record = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value)
const sha256 = (text: string) => createHash("sha256").update(text).digest("hex")

export function reportNative(marker: string, packages: readonly Readonly<Record<string, unknown>>[], effects: readonly string[]): void {
  if (effects.length) { stdout.write(`\n${marker}{}`); return }
  const capabilities = new Map<string, DescribedCapability>()
  const events = new Map<string, { readonly id: string; readonly data: object }>()
  for (const exports of packages) {
    const values = Object.values(exports).flatMap((value) => isDescribed(value) || !record(value) ? [value] : Object.values(value))
    for (const value of values) {
      if (capability(value)) {
        const info = describeCapability(value, sha256)
        const previous = capabilities.get(info.id)
        if (previous && JSON.stringify(previous) !== JSON.stringify(info)) { stdout.write(`\n${marker}{}`); return }
        capabilities.set(info.id, info)
      } else if (event(value)) {
        const info = { id: value.id, data: value.data }
        const previous = events.get(info.id)
        if (previous && JSON.stringify(previous) !== JSON.stringify(info)) { stdout.write(`\n${marker}{}`); return }
        events.set(info.id, info)
      }
    }
  }
  stdout.write(`\n${marker}${JSON.stringify({ capabilities: [...capabilities.values()], events: [...events.values()] })}`)
}
