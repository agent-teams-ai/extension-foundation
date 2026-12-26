import { Value } from "typebox/value"
import { isRecord, manifestLimits, notCanonical, pointer, problem, schemaProblems, sizeProblems, namedLists, tooDeep } from "./limits.ts"
import { isExportName } from "./export-name.ts"
import { isPluginId, isSegment, isStepName, isVersion } from "./ids.ts"
import { manifestSchema } from "./schema.ts"
import type { Manifest, Problem } from "./types.ts"

// A web standard of every runtime, declared here: this package compiles without page or Node types.
declare const TextDecoder: new (label: "utf-8", options: { fatal: true }) => { decode(bytes: Uint8Array): string }

export type ManifestReading =
  | { readonly ok: true; readonly manifest: Manifest; readonly ignored: readonly string[] }
  | { readonly ok: false; readonly problems: readonly Problem[] }

const refused = (problems: readonly Problem[]): ManifestReading => ({ ok: false, problems: problems.slice(0, manifestLimits.problems) })
const rebuild = "build the plugin again with the kit"

const isManifest = (value: unknown): value is Manifest => Value.Check(manifestSchema, value)

const reservedNames = new Set(["__proto__", "constructor", "prototype"])

function reserved(value: unknown, at: string): Problem[] {
  if (typeof value !== "object" || value === null) {
    return []
  }
  return Object.entries(value).flatMap(([key, child]) => {
    const here = pointer(at, key)
    const own = !Array.isArray(value) && reservedNames.has(key)
    return [
      ...(own ? [problem("reserved-name", here, `"${key}" is a reserved name`, "rename this property")] : []),
      ...reserved(child, here),
    ]
  })
}

/** JSON Pointers of the fields the schema does not know. Closed objects have failed the check before. */
function unknownFields(schema: unknown, value: unknown, at: string): string[] {
  if (!isRecord(schema)) {
    return []
  }
  if (Array.isArray(schema.anyOf)) {
    const branch: unknown = schema.anyOf.find((entry) => isRecord(entry) && Value.Check(entry, value))
    return unknownFields(branch, value, at)
  }
  if (Array.isArray(value)) {
    return value.flatMap((entry, index) => unknownFields(schema.items, entry, pointer(at, index)))
  }
  const { properties, patternProperties } = schema
  if (!isRecord(value)) {
    return []
  }
  if (isRecord(patternProperties)) {
    const [entrySchema] = Object.values(patternProperties)
    return Object.entries(value).flatMap(([key, entry]) => unknownFields(entrySchema, entry, pointer(at, key)))
  }
  if (!isRecord(properties)) {
    return []
  }
  const known = new Map(Object.entries(properties))
  return Object.entries(value).flatMap(([key, entry]) => known.has(key)
    ? unknownFields(known.get(key), entry, pointer(at, key))
    : [pointer(at, key)])
}

function schemas(manifest: Manifest): Problem[] {
  const { places, operations, events } = manifest.opens
  return [
    ...places.flatMap((place, i) => schemaProblems(place.input, `/opens/places/${i}/input`)),
    ...manifest.opens.items.flatMap((item, i) => schemaProblems(item.input, `/opens/items/${i}/input`)),
    ...operations.flatMap((operation, i) => [
      ...schemaProblems(operation.input, `/opens/operations/${i}/input`),
      ...schemaProblems(operation.output, `/opens/operations/${i}/output`),
    ]),
    ...events.flatMap((event, i) => schemaProblems(event.data, `/opens/events/${i}/data`)),
    ...manifest.state.flatMap((state, i) => [
      ...(state.key === undefined ? [] : schemaProblems(state.key, `/state/${i}/key`)),
      ...schemaProblems(state.value, `/state/${i}/value`),
    ]),
    ...manifest.settings.flatMap((setting, i) =>
      setting.kind === "value" ? schemaProblems(setting.schema, `/settings/${i}/schema`) : []),
  ]
}

const misshaped = (at: string, name: string, form: string): Problem =>
  problem("bad-shape", at, `"${name}" is not of the form ${form}`, "use lower case letters, digits and single hyphens")

function pluginId(id: string): Problem[] {
  if (isPluginId(id)) {
    return []
  }
  return id.split("/").at(0) === "host"
    ? [problem("reserved-name", "/id", "the namespace host belongs to the platform", "choose another owner")]
    : [misshaped("/id", id, "<owner>/<name>")]
}

function namespaces(manifest: Manifest): Problem[] {
  const whole = pluginId(manifest.id)
  if (whole.length > 0) {
    return whole
  }
  const own = `${manifest.id}/`
  const foreign = (at: string, name: string): Problem[] => {
    if (!name.startsWith(own)) {
      return [problem("foreign-name", at, `"${name}" is outside ${own}`, `start the name with ${own}`)]
    }
    return isSegment(name.slice(own.length)) ? [] : [misshaped(at, name, `${own}<name>`)]
  }
  return [
    ...manifest.contributes.flatMap((entry, i) => foreign(`/contributes/${i}/id`, entry.id)),
    ...namedLists(manifest).flatMap(({ at, entries }) => entries.flatMap((entry, i) => [
      ...foreign(`${at}/${i}/id`, entry.id),
      ...(entry.renamedFrom ?? []).flatMap((name, j) => foreign(`${at}/${i}/renamedFrom/${j}`, name)),
    ])),
  ]
}

const duplicate = (at: string, name: string): Problem =>
  problem("duplicate-id", at, `"${name}" is used twice`, "give each of them its own name")

const repeated = (at: string, entries: readonly { readonly id: string }[]): Problem[] => {
  const seen = new Set<string>()
  return entries.flatMap((entry, i) => {
    if (seen.has(entry.id)) {
      return [duplicate(`${at}/${i}/id`, entry.id)]
    }
    seen.add(entry.id)
    return []
  })
}

/** A spot, and the copy of it on an item, lists its ways; no other place does. */
function spotWays(manifest: Manifest): Problem[] {
  const { places, items } = manifest.opens
  return [{ at: "/opens/places", entries: places }, { at: "/opens/items", entries: items }]
    .flatMap(({ at, entries }) => entries.flatMap((entry, i) => (entry.kind === "spot") === (entry.at !== undefined)
      ? []
      : [problem("bad-shape", `${at}/${i}/at`, "`at` belongs to a spot and only to a spot", rebuild)]))
}

/** A generator writes these names into code, so they are judged here and not only by the builder. */
function exportNames(manifest: Manifest): Problem[] {
  const seen = new Set<string>()
  const claim = (at: string, name: string): Problem[] => {
    if (!isExportName(name)) {
      return [problem("bad-export-name", at, `"${name}" cannot name an export`, "use a plain name that is not a reserved word")]
    }
    if (seen.has(name)) {
      return [problem("duplicate-export", at, `"${name}" is exported twice`, "give each definition its own name")]
    }
    seen.add(name)
    return []
  }
  const { places, items, operations, events } = manifest.opens
  return [
    ...[
      { at: "/opens/places", entries: places }, { at: "/opens/items", entries: items },
      { at: "/opens/operations", entries: operations }, { at: "/opens/events", entries: events },
    ].flatMap(({ at, entries }) => entries.flatMap((entry, i) => claim(`${at}/${i}/exportName`, entry.exportName))),
    ...manifest.state.flatMap((state, i) => {
      const at = `/state/${i}/exportName`
      if ((state.exportName !== undefined) !== state.allow.includes("read")) {
        return [problem("bad-shape", at, "exactly a state others may read has an export name", rebuild)]
      }
      return state.exportName === undefined ? [] : claim(at, state.exportName)
    }),
  ]
}

function duplicates(manifest: Manifest): Problem[] {
  const { places, items, operations, events } = manifest.opens
  const taken = new Set([places, operations, events, manifest.state].flatMap((list) => list.map((entry) => entry.id)))
  // The `add` made from an own item carries the ID of that item on purpose.
  const clashes = manifest.contributes.flatMap((entry, i) => {
    const item = items.find((candidate) => candidate.id === entry.id)
    const fromItem = item === undefined || (entry.action === "add" && entry.target === item.place)
    return taken.has(entry.id) || !fromItem ? [duplicate(`/contributes/${i}/id`, entry.id)] : []
  })
  return [
    ...repeated("/contributes", manifest.contributes),
    ...namedLists(manifest).flatMap(({ at, entries }) => repeated(at, entries)),
    ...clashes,
    ...exportNames(manifest),
  ]
}

function files(manifest: Manifest): Problem[] {
  const paths = new Set(manifest.files.map((file) => file.path))
  const unknown = (at: string, path: string | undefined): Problem[] => path === undefined || paths.has(path) ? [] :
    [problem("unknown-file", at, `"${path}" is not in files`, rebuild)]
  return manifest.contributes.flatMap((entry, i) => [
    ...unknown(`/contributes/${i}/file`, entry.file),
    ...(entry.views ?? []).flatMap((view, j) => [
      ...unknown(`/contributes/${i}/views/${j}/web`, view.web),
      ...unknown(`/contributes/${i}/views/${j}/shared`, view.shared),
      ...unknown(`/contributes/${i}/views/${j}/style`, view.style),
    ]),
  ])
}

function steps(manifest: Manifest): Problem[] {
  const logic = new Set(manifest.files.filter((file) => file.purpose === "logic").map((file) => file.path))
  return manifest.state.flatMap((state, i) => {
    const at = `/state/${i}/steps`
    if (state.keep === "session" && state.steps !== undefined) {
      return [problem("bad-shape", at, "a state of one session has no steps", rebuild)]
    }
    const seen = new Set<string>()
    return (state.steps ?? []).flatMap(({ name, file }, j) => {
      const repeats = seen.has(name)
      seen.add(name)
      return [
        ...(isStepName(name) ? [] : [problem("bad-shape", `${at}/${j}/name`, `"${name}" cannot name a step`, rebuild)]),
        ...(repeats ? [duplicate(`${at}/${j}/name`, name)] : []),
        ...(logic.has(file) ? [] : [problem("unknown-file", `${at}/${j}/file`, `"${file}" is not a logic file in files`, rebuild)]),
      ]
    })
  })
}

/** Public defaults enter generated readable contracts, so they must fit the declared value. */
function initialValues(manifest: Manifest): Problem[] {
  return manifest.state.flatMap((state, index) => Value.Check(state.value, state.initial) ? [] : [
    problem("bad-shape", `/state/${index}/initial`, "the public initial value does not fit the state schema", rebuild),
  ])
}

/** Actions carry exactly their operation; a view contribution must carry a view. */
function presentation(manifest: Manifest): Problem[] {
  const places = new Map(manifest.opens.places.map((place) => [place.id, place.kind]))
  return manifest.contributes.flatMap((entry, index) => {
    const at = `/contributes/${index}`
    const run = entry.fields.run
    if (run !== undefined) {
      const valid = entry.action === "add" && typeof run === "string" && run.split("/").length === 3
        && entry.views === undefined && entry.file === undefined
        && entry.uses.length === 1 && entry.uses[0]?.id === run
        && (places.get(entry.target) === undefined || places.get(entry.target) === "menu-action")
      return valid ? [] : [problem("bad-shape", at, "an action has one run operation in uses and no views or file", rebuild)]
    }
    // The add grammar requires a presentation; it does not identify an external target's kind.
    // Cross-manifest kind agreement is checked only with that target's authoritative definition.
    const needsPresentation = entry.action === "add" && entry.target !== "host/schedule"
    const path = entry.fields.path
    return [
      ...(needsPresentation && (entry.views?.length ?? 0) === 0 ? [problem("bad-shape", `${at}/views`, "an add has at least one view or a run operation", rebuild)] : []),
      ...(places.get(entry.target) === "menu-action" ? [problem("bad-shape", `${at}/fields/run`, "a menu action has a run operation", rebuild)] : []),
      ...(places.get(entry.target) === "page" && path !== undefined && (typeof path !== "string" || !/^[a-z0-9-]{1,64}$/u.test(path))
        ? [problem("bad-shape", `${at}/fields/path`, "a page path has 1-64 lower-case letters, digits or hyphens", rebuild)] : []),
    ]
  })
}

function decode(bytes: Uint8Array): { readonly document: unknown } | Problem {
  if (bytes.byteLength > manifestLimits.bytes) {
    return problem("too-large", "", `larger than ${manifestLimits.bytes} bytes`, "make the manifest smaller")
  }
  let text: string
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes)
  } catch {
    return problem("bad-encoding", "", "not UTF-8", "save the manifest as UTF-8")
  }
  try {
    const document: unknown = JSON.parse(text)
    return { document }
  } catch {
    return problem("bad-json", "", "not JSON", rebuild)
  }
}

/** The depth, the format and the critical names are judged before the shape. */
function header(document: unknown): Problem[] {
  if (tooDeep(document)) {
    return [problem("too-deep", "", `nested deeper than ${manifestLimits.documentDepth}`, "flatten the manifest")]
  }
  const unreadable = notCanonical(document, "")
  if (unreadable.length > 0) {
    return unreadable
  }
  if (!isRecord(document)) {
    return [problem("bad-shape", "", "not an object", rebuild)]
  }
  if (document.format !== 1) {
    return [problem("unsupported-format", "/format", "only format 1 is read", "build for format 1 or update the Host")]
  }
  // Format 1 defines no critical names.
  return (Array.isArray(document.critical) ? document.critical : []).map((name, i) => typeof name === "string"
    ? problem("critical-field", `/critical/${i}`, `unknown critical field "${name}"`, "update the Host")
    : problem("bad-shape", `/critical/${i}`, "not a name", rebuild))
}

function versions(manifest: Manifest): Problem[] {
  const written = [["/version", manifest.version], ["/builtWith", manifest.builtWith]] as const
  return written.flatMap(([at, value]) => isVersion(value)
    ? [] : [problem("bad-shape", at, "not an exact version", "use <major>.<minor>.<patch>")])
}

function judge(manifest: Manifest): Problem[] {
  for (const group of [sizeProblems, versions, schemas, initialValues, namespaces, duplicates, files, steps, presentation]) {
    const problems = group(manifest)
    if (problems.length > 0) {
      return problems
    }
  }
  return []
}

export function readManifest(bytes: Uint8Array): ManifestReading {
  const decoded = decode(bytes)
  if (!("document" in decoded)) {
    return refused([decoded])
  }
  const { document } = decoded
  const early = header(document)
  if (early.length > 0) {
    return refused(early)
  }
  const names = reserved(document, "")
  if (names.length > 0) {
    return refused(names)
  }
  if (!isManifest(document)) {
    return refused(Value.Errors(manifestSchema, document).slice(0, manifestLimits.shapeProblems)
      .map((error) => problem("bad-shape", error.instancePath, error.message, rebuild)))
  }
  const ways = spotWays(document)
  if (ways.length > 0) {
    return refused(ways)
  }
  const problems = judge(document)
  return problems.length > 0
    ? refused(problems)
    : { ok: true, manifest: document, ignored: unknownFields(manifestSchema, document, "").toSorted() }
}
