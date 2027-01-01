import { randomUUID } from "node:crypto"
import type { Json } from "@extension-foundation/core"
import type { PluginFiles } from "../features/plugin-instance/contracts/files.ts"
import { snapshotPackage, verifiedResource } from "../features/plugin-instance/adapters/verified-files.ts"
import { isJson, record } from "./plan.ts"
import { loadBuiltBytes } from "./load-bytes.ts"

type Changed = (state: string, value: Json) => void
interface WritableCell {
  readonly set: (value: Json) => Promise<void>
  readonly update: (next: (current: Json) => Json) => Promise<Json>
}
const writableCell = (value: unknown): value is WritableCell =>
  record(value) && typeof value.set === "function" && typeof value.update === "function"
const observedCell = (cell: unknown, state: string, changed: Changed): unknown => {
  if (!writableCell(cell)) { return cell }
  return { ...cell,
    set: async (value: Json) => {
      await cell.set(value)
      if (isJson(value)) { changed(state, value) }
    },
    update: async (next: (current: Json) => Json) => {
      const value = await cell.update(next)
      if (isJson(value)) { changed(state, value) }
      return value
    },
  }
}
interface StateContext { readonly state: (definition: object, key?: Json) => unknown }
const stateContext = (value: unknown): value is StateContext => record(value) && typeof value.state === "function"
const context = (value: unknown, changed: Changed): unknown => {
  if (!stateContext(value)) { return value }
  return { ...value, state: (definition: object, key?: Json) => {
    const name = record(definition) && typeof definition.id === "string" ? definition.id : "state"
    return observedCell(value.state(definition, key), name, changed)
  } }
}

interface RunModule { readonly run: (...args: unknown[]) => unknown }
const runModule = (value: unknown): value is RunModule => record(value) && typeof value.run === "function"

/** The normal Host loader imports exact built bytes. Observation delegates every state write to its real owner. */
export function trialFiles(changed: Changed): PluginFiles {
  const incarnation = randomUUID()
  const kept = new Map<string, ReadonlyMap<string, Uint8Array>>()
  return {
    put: async (contents) => { const snapshot = snapshotPackage(contents); kept.set(snapshot.digest, snapshot.files) },
    read: async (file, signal) => verifiedResource(file, kept.get(file.packageDigest)?.get(file.path), signal),
    load: async (digest, path) => {
      const bytes = kept.get(digest)?.get(path)
      if (bytes === undefined) { throw new Error("trial module is absent") }
      const loaded: unknown = await loadBuiltBytes(bytes, `${incarnation}/${encodeURIComponent(digest)}`)
      if (!runModule(loaded)) { return loaded }
      const run = loaded.run
      return { ...loaded, run: (...args: unknown[]) => {
        const last = args.length - 1
        const given = args.map((entry, index) => index === last ? context(entry, changed) : entry)
        return run(...given)
      } }
    },
    remove: async (digest) => { kept.delete(digest) },
  }
}
