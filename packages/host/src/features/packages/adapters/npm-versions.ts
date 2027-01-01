import { valid } from "semver"
import { PackageRefused } from "../contracts/errors.ts"
import type { SourceVersion } from "../contracts/source.ts"

const object = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

/** Malformed documents fail; individual unusable versions are omitted. */
export const npmVersions = (bytes: Uint8Array, name: string): readonly SourceVersion[] => {
  const doc: unknown = JSON.parse(new TextDecoder().decode(bytes))
  if (!object(doc) || !object(doc.versions) || !object(doc.time)) {
    throw new PackageRefused({ code: "offline" })
  }
  const times = new Map(Object.entries(doc.time))
  const result: SourceVersion[] = []
  for (const [version, entry] of Object.entries(doc.versions)) {
    const time = times.get(version)
    if (valid(version) !== version || !object(entry) || entry.deprecated !== undefined || typeof time !== "string") {continue}
    const at = Date.parse(time)
    if (Number.isFinite(at)) {result.push(Object.freeze({ version, reference: `npm:${name}@${version}`, at }))}
  }
  return Object.freeze(result)
}
