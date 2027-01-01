import { Value } from "typebox/value"
import { isRecord, manifestLimits, notCanonical, pointer, problem, schemaProblems, sizeProblems, namedLists, tooDeep } from "./limits.ts"
import { isExportName } from "./export-name.ts"
import { isPluginId, isSegment, isStepName, isVersion } from "./ids.ts"
import { manifestSchema } from "./schema.ts"
import { isPublicSettingSchema } from "./public-settings.ts"
import { canonicalJson } from "./canonical-json.ts"
import type { Manifest, ManifestContribution, ManifestContractDependency, ManifestContractReference, ManifestLocalContractReference, ManifestOperation, Problem } from "./types.ts"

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

/** Standard kinds are unqualified; special component names are explicitly owner-qualified. */
function componentProblems(names: readonly string[], at: string): Problem[] {
  const problems: Problem[] = []
  let previous: string | undefined
  let index = 0
  for (const name of names) {
    const path = `${at}/${index++}`
    const parts = name.split("/")
    if ((parts.length !== 2 && parts.length !== 3) || !parts.every(isSegment)) {
      problems.push(problem("bad-shape", path, "a special component has an owner-qualified name", rebuild))
    } else if (previous !== undefined && previous >= name) {
      problems.push(problem("bad-shape", path, "special components must be sorted", rebuild))
    }
    previous = name
  }
  return problems
}

function viewComponents(manifest: Manifest): Problem[] {
  return manifest.contributes.flatMap((entry, i) => (entry.views ?? []).flatMap((view, j) =>
    componentProblems(view.components ?? [], `/contributes/${i}/views/${j}/components`)))
}

/** Public defaults enter generated readable contracts, so they must fit the declared value. */
function initialValues(manifest: Manifest): Problem[] {
  return manifest.state.flatMap((state, index) => Value.Check(state.value, state.initial) ? [] : [
    problem("bad-shape", `/state/${index}/initial`, "the public initial value does not fit the state schema", rebuild),
  ])
}

/** An action carries exactly its operation and cannot also load a view or logic file. */
function actionPresentation(entry: ManifestContribution, kind: string | undefined, at: string): Problem[] {
  const run = entry.fields.run
  const [firstUse] = entry.uses
  const valid = entry.action === "add" && typeof run === "string" && run.split("/").length === 3
    && entry.views === undefined && entry.file === undefined
    && entry.uses.length === 1 && firstUse?.id === run
    && (kind === undefined || kind === "menu-action")
  return valid ? [] : [problem("bad-shape", at, "an action has one run operation in uses and no views or file", rebuild)]
}

/** A declared view and the built-in schedule retain their distinct presentation rules. */
function viewPresentation(entry: ManifestContribution, kind: string | undefined, at: string): Problem[] {
  const needsPresentation = entry.action === "add" && entry.target !== "host/schedule"
  const path = entry.fields.path
  return [
    ...(needsPresentation && (entry.views?.length ?? 0) === 0 ? [problem("bad-shape", `${at}/views`, "an add has at least one view or a run operation", rebuild)] : []),
    ...(kind === "menu-action" ? [problem("bad-shape", `${at}/fields/run`, "a menu action has a run operation", rebuild)] : []),
    ...(kind === "page" && path !== undefined && (typeof path !== "string" || !/^[a-z0-9-]{1,64}$/u.test(path))
      ? [problem("bad-shape", `${at}/fields/path`, "a page path has 1-64 lower-case letters, digits or hyphens", rebuild)] : []),
  ]
}

function presentation(manifest: Manifest): Problem[] {
  const places = new Map(manifest.opens.places.map((place) => [place.id, place.kind]))
  return manifest.contributes.flatMap((entry, index) => {
    const at = `/contributes/${index}`
    const kind = places.get(entry.target)
    // Structural presentation is known here; an external target's kind is not inferred.
    return entry.fields.run === undefined ? viewPresentation(entry, kind, at) : actionPresentation(entry, kind, at)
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

const packagePart = (part: string): boolean => part.length > 0 && part !== "." && part !== ".." &&
  /^[a-z0-9._-]+$/u.test(part)

function publicSettings(manifest: Manifest): Problem[] {
  const projection = manifest.publicSettings
  if (projection === undefined) {return []}
  const names = new Set<string>()
  let previous = ""
  for (const field of projection.fields) {
    const original = manifest.settings.find((setting) => setting.name === field.name)
    const matches = manifest.settings.length === 0 || (original !== undefined && original.kind === field.kind &&
      (field.kind === "secret" || (original.kind === "value" && canonicalJson(original.schema) === canonicalJson(field.schema))))
    if (!field.name || ["__proto__", "prototype", "constructor"].includes(field.name) || names.has(field.name) ||
      (previous !== "" && previous >= field.name) || (field.kind === "value" && !isPublicSettingSchema(field.schema)) || !matches) {
      return [problem("bad-public-settings", "/publicSettings", "the public settings projection is invalid or inconsistent", "publish only approved exact safe structural types and rebuild")]
    }
    names.add(field.name)
    previous = field.name
  }
  return projection.fields.length === 0 ? [problem("bad-public-settings", "/publicSettings", "the public settings projection is empty", "publish a field type or remove the projection")] : []
}

const settingsId = (id: string): boolean => id === "host/settings"

function localReferenceValid(manifest: Manifest, operation: ManifestOperation, reference: ManifestLocalContractReference): boolean {
  const use = operation.uses.find((item) => item.id === reference.id)
  if (reference.kind === "settings") {
    return settingsId(reference.id) && (manifest.publicSettings?.fields.length ?? 0) > 0 && use !== undefined &&
      use.on === undefined && use.only === undefined && use.optional === undefined && use.why === undefined
  }
  return reference.id !== operation.id && manifest.opens.operations.some((item) => item.id === reference.id) &&
    use !== undefined && manifest.needs.some((need) => need.id === reference.id)
}

function ownerPackageValid(name: string): boolean {
  const parts = name.split("/")
  const first = parts.at(0) ?? ""
  const scoped = parts.length === 2 && first.startsWith("@") && packagePart(first.slice(1)) && packagePart(parts.at(1) ?? "")
  return scoped || (parts.length === 1 && packagePart(parts.at(0) ?? ""))
}

function closureEdgeValid(edge: ManifestContractDependency, owner: string, byPath: ReadonlyMap<string, ManifestContractDependency>): boolean {
  const parent = byPath.get(JSON.stringify(edge.path.slice(0, -1)))
  const rooted = edge.path.at(0) === owner && edge.path.every(ownerPackageValid) && new Set(edge.path).size === edge.path.length
  const linked = edge.path.length === 2 || (parent !== undefined && parent.absent !== true)
  const described = edge.absent === true ? edge.version === undefined && edge.digest === undefined
    : edge.version !== undefined && isVersion(edge.version) && edge.digest !== undefined
  return rooted && linked && described
}

function externalReferenceProblems(manifest: Manifest, reference: ManifestContractReference, at: string): Problem[] {
  const problems: Problem[] = []
  const suffix = reference.entry === reference.package ? [] : reference.entry.startsWith(`${reference.package}/`)
    ? reference.entry.slice(reference.package.length + 1).split("/") : [""]
  if (!ownerPackageValid(reference.package) || suffix.some((part) => !packagePart(part)) || !isVersion(reference.version) ||
    manifest.opens.operations.some((item) => item.id === reference.id) || reference.path.some((part) => part === "__proto__" || part === "prototype" || part === "constructor")) {
    problems.push(problem("bad-owner-reference", at, `invalid public reference for "${reference.id}"`, "rebuild from the owner source"))
  }
  const paths = new Set<string>()
  const byPath = new Map(reference.closure.map((edge) => [JSON.stringify(edge.path), edge] as const))
  let previous = ""
  for (const edge of reference.closure) {
    const path = JSON.stringify(edge.path)
    if (!closureEdgeValid(edge, reference.package, byPath) || paths.has(path) || (previous !== "" && previous >= path)) {
      problems.push(problem("bad-owner-reference", at, `invalid dependency closure for "${reference.id}"`, "rebuild from the owner source"))
    }
    paths.add(path)
    previous = path
  }
  return problems
}

function operationReferenceProblems(manifest: Manifest, operation: ManifestOperation, index: number): Problem[] {
  const record = operation.contractReferences
  if (record === undefined) {return []} // Legacy inputs remain readable; the generator supplies a migration diagnostic.
  const at = `/opens/operations/${index}/contractReferences`
  const seen = new Set<string>()
  const problems: Problem[] = []
  for (const reference of record.entries) {
    if ("local" in reference) {
      if (!localReferenceValid(manifest, operation, reference) || seen.has(reference.id)) {
        problems.push(problem("bad-owner-reference", at, `invalid local reference for "${reference.id}"`, "rebuild from the owner source"))
      }
    } else {
      problems.push(...externalReferenceProblems(manifest, reference, at))
      if (seen.has(reference.id) || !operation.uses.some((use) => use.id === reference.id) ||
        !manifest.needs.some((need) => need.id === reference.id)) {
        problems.push(problem("bad-owner-reference", at, `conflicting or unused reference for "${reference.id}"`, "rebuild from the owner source"))
      }
    }
    seen.add(reference.id)
  }
  if (operation.uses.some((use) => !seen.has(use.id))) {
    problems.push(problem("bad-owner-reference", at, "an operation dependency has no owner reference", "rebuild from the owner source"))
  }
  return problems
}

function contractReferences(manifest: Manifest): Problem[] {
  const referenceProblems = manifest.opens.operations.flatMap((operation, index) => operationReferenceProblems(manifest, operation, index))
  if (referenceProblems.length > 0) {return referenceProblems}
  const byId = new Map(manifest.opens.operations.map((operation) => [operation.id, operation] as const))
  const active = new Set<string>(), done = new Set<string>()
  const cycle = (id: string): boolean => {
    if (done.has(id)) {return false}
    if (active.has(id)) {return true}
    active.add(id)
    for (const reference of byId.get(id)?.contractReferences?.entries ?? []) {
      if ("local" in reference && reference.kind === "operation" && cycle(reference.id)) {return true}
    }
    active.delete(id)
    done.add(id)
    return false
  }
  for (const operation of manifest.opens.operations) {
    if (cycle(operation.id)) {return [problem("bad-owner-reference", "/opens/operations", `local operation cycle at "${operation.id}"`, "remove the cycle and rebuild")]}
  }
  return []
}

function judge(manifest: Manifest): Problem[] {
  for (const group of [sizeProblems, versions, schemas, initialValues, namespaces, duplicates, publicSettings, contractReferences, files, steps, presentation, viewComponents]) {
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
