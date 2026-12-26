import { createHash } from "node:crypto"
import { stdout } from "node:process"
import { defineCapability, describeCapability, describePlugin, isDescribed } from "@extension-foundation/core"
import type { Described, DescribedCapability, JsonSchema, Manifest, Plugin, Problem } from "@extension-foundation/core"
import { Type } from "typebox"
import type { TSchema } from "typebox"
import type { DescribedKind, Found, Report } from "./types.ts"

export interface ProbeInput {
  readonly exports: Readonly<Record<string, unknown>>
  readonly marker: string
  readonly effects: readonly string[]
  readonly find?: string | undefined
  readonly kind?: DescribedKind | undefined
}

type Path = readonly string[]
type Capability = Parameters<typeof describeCapability>[0]
type Definition = Described & { readonly id: string }
interface State extends Definition { readonly value: unknown; readonly key?: unknown }
interface Component { readonly kind: string; readonly props: object }

// The probe stops here, far above what an answer holds and far below what the process may print.
const maximumBytes = 1024 * 1024
const maximumText = 200

const sha256 = (text: string): string => createHash("sha256").update(text).digest("hex")

const isPlain = (value: unknown): value is Readonly<Record<string, unknown>> => {
  if (typeof value !== "object" || value === null) return false
  const prototype: unknown = Object.getPrototypeOf(value)
  return prototype === Object.prototype || prototype === null
}

const isSchema = (value: unknown): value is TSchema => isPlain(value)

const isComponent = (value: unknown): value is Component => isPlain(value) && !isDescribed(value)
  && typeof value["kind"] === "string" && isPlain(value["props"]) && ("type" in value["props"] || "anyOf" in value["props"])

const isCapability = (value: unknown): value is Capability => isDescribed(value) && value.kind === "capability"
const isDefinition = (value: unknown): value is Definition => isDescribed(value)
  && ["place", "item", "operation", "event"].includes(value.kind) && "id" in value
// A state of another plugin, as a contract package declares it.
const isState = (value: unknown): value is State => isDescribed(value) && value.kind === "state" && "st" in value

const isWanted = (value: unknown): boolean => isCapability(value) || isDefinition(value) || isState(value) || isComponent(value)

const shorter = (path: Path, other: Path): Path => path.join(".") < other.join(".") ? path : other

/** Exported definitions, also one level inside an exported object; each once, under its smallest name. */
const collect = (exports: ProbeInput["exports"]): ReadonlyMap<unknown, Path> => {
  const paths = new Map<unknown, Path>()
  const add = (value: unknown, path: Path): void => {
    const known = paths.get(value)
    paths.set(value, known === undefined ? path : shorter(path, known))
  }
  for (const [name, value] of Object.entries(exports)) {
    if (isWanted(value)) add(value, [name])
    else if (isPlain(value) && !isDescribed(value)) {
      for (const [key, inner] of Object.entries(value)) if (isWanted(inner)) add(inner, [name, key])
    }
  }
  return paths
}

/** A schema as a manifest would hold it: `core` reads it, as it reads the schema of a capability. */
const schemaOf = (schema: unknown): JsonSchema => {
  const input = isSchema(schema) ? schema : Type.Object({})
  return describeCapability(defineCapability("kit/schema.of", { input, output: input, effect: "read" }), sha256).input
}

const capabilityOf = (described: DescribedCapability, path: Path): Found => {
  const { id, effect, input, output, object, only } = described
  return {
    id, path, kind: "capability", effect, input, output,
    ...(object === undefined ? {} : { object: { type: object.type, id: [...object.id] } }),
    ...(only === undefined ? {} : { only: { schema: only.schema, required: only.required } }),
  }
}

const fieldsOf: Readonly<Record<string, readonly string[]>> =
  { tab: ["title", "icon"], "menu-action": ["title"], spot: ["at"] }

const placed = ({ kind, input }: { readonly kind: string; readonly input: JsonSchema }) =>
  ({ input, placeKind: kind, fields: fieldsOf[kind] ?? [] })

type Paths = (exportName: string | undefined) => Path

const openedOf = ({ opens }: Manifest, pathOf: Paths): readonly Found[] => [
  ...opens.places.map((place): Found => ({
    id: place.id, path: pathOf(place.exportName), kind: "place", ...placed(place),
    ...(place.at === undefined ? {} : { allow: place.at }),
  })),
  ...opens.items.map((item): Found =>
    ({ id: item.id, path: pathOf(item.exportName), kind: "item", ...placed(item), allow: item.allow })),
  ...opens.operations.map((operation): Found => ({
    id: operation.id, path: pathOf(operation.exportName), kind: "operation", input: operation.input,
    output: operation.output, allow: operation.allow,
    ...(operation.object === undefined ? {} : { object: operation.object }),
  })),
  ...opens.events.map((event): Found => ({
    id: event.id, path: pathOf(event.exportName), kind: "event", input: event.data,
    ...(event.object === undefined ? {} : { object: { ...event.object } }),
  })),
]

interface Group { readonly found: readonly Found[]; readonly problems: readonly Problem[] }

/** The definitions of one namespace are described as if a plugin of that name opened them. */
const describeGroup = (owner: string, group: readonly (readonly [Definition, Path])[]): Group => {
  const paths = new Map(group.map(([, path], index) => [`d${index}`, path]))
  const plugin: Plugin = { kind: "plugin", id: owner, contributes: [] }
  const described = describePlugin({
    plugin, definitions: group.map(([definition], index) => [`d${index}`, definition] as const),
    identity: { version: "0.0.0", title: owner, builtWith: "0.0.0" },
    fileOf: () => undefined, viewOf: () => undefined, installed: [], environment: [], files: [], sha256,
  })
  if (!described.ok) return { found: [], problems: described.problems }
  return { found: openedOf(described.manifest, (name) => paths.get(name ?? "") ?? []), problems: [] }
}

const opened = (paths: ReadonlyMap<unknown, Path>): readonly Group[] => {
  const groups = new Map<string, (readonly [Definition, Path])[]>()
  for (const [value, path] of paths) {
    if (!isDefinition(value)) continue
    const owner = value.id.slice(0, value.id.lastIndexOf("/"))
    groups.set(owner, [...groups.get(owner) ?? [], [value, path]])
  }
  return [...groups].map(([owner, group]) => describeGroup(owner, group))
}

const others = (value: unknown, path: Path): readonly Found[] => {
  if (isCapability(value)) return [capabilityOf(describeCapability(value, sha256), path)]
  if (isState(value)) {
    const key = value.key === undefined ? {} : { input: schemaOf(value.key) }
    return [{ id: value.id, path, kind: "state", ...key, output: schemaOf(value.value) }]
  }
  return isComponent(value) ? [{ id: value.kind, path, kind: "component", input: schemaOf(value.props) }] : []
}

/** Texts of a package are data: long ones are cut. */
const short = (value: unknown, key = ""): unknown => {
  if (typeof value === "string") {
    return ["title", "description", "default", "examples"].includes(key) ? value.slice(0, maximumText) : value
  }
  if (Array.isArray(value)) return value.map((entry) => short(entry, key))
  if (typeof value !== "object" || value === null) return value
  return Object.fromEntries(Object.entries(value).map(([name, entry]) => [name, short(entry, name)]))
}

const titles = (value: unknown): readonly string[] => typeof value !== "object" || value === null ? []
  : Object.entries(value).flatMap(([key, entry]) => key === "title" && typeof entry === "string" ? [entry] : titles(entry))

const matches = ({ find, kind }: ProbeInput) => (entry: Found): boolean => {
  if (kind !== undefined && entry.kind !== kind) return false
  if (find === undefined) return true
  const texts = [entry.id, entry.path.join("."), ...titles([entry.input, entry.output])]
  return texts.some((text) => text.toLowerCase().includes(find.toLowerCase()))
}

const sortKey = ({ id, path }: Found): string => `${id} ${path.join(".")}`

const reportOf = (input: ProbeInput): Report => {
  const paths = collect(input.exports)
  const groups = opened(paths)
  const found = [...groups.flatMap((group) => group.found), ...[...paths].flatMap(([value, path]) => others(value, path))]
  const kept: Found[] = []
  let bytes = 0
  const wanted = found.filter(matches(input)).toSorted((left, right) => sortKey(left) < sortKey(right) ? -1 : 1)
  for (const entry of wanted) {
    const cut = short(entry) as Found
    bytes += Buffer.byteLength(JSON.stringify(cut))
    if (bytes > maximumBytes) break
    kept.push(cut)
  }
  return { effects: input.effects, problems: groups.flatMap((group) => group.problems), found: kept, cut: kept.length < wanted.length }
}

export function report(input: ProbeInput): void {
  stdout.write(`\n${input.marker}${JSON.stringify(reportOf(input))}`)
}
