import type { Described, DescribedContribution, DescribedUse, DescribedView, Plugin } from "../contract/index.ts"
import { canonicalJson, isPublicSettingSchema, isPublicSettingSource } from "../manifest/index.ts"
import type {
  Json, JsonSchema, Manifest, ManifestContribution, ManifestNeed, ManifestObject, ManifestOpens, ManifestPublicSetting, ManifestSetting,
  ManifestState, ManifestView, NeedUse, Problem,
} from "../manifest/index.ts"
import { checkExportNames, definitionKinds, exportNames, isDefinition, isOpened, objectOf, renamed } from "./definitions.ts"
import type { Definition, EventDefinition, Needed, Named, OperationDefinition, PlaceDefinition, SettingDescriptor, StateDefinition } from "./definitions.ts"
import { byId, problem, sorted, sortProblems } from "./problems.ts"
import type { ProblemCode } from "./problems.ts"
import { requiresOf } from "./requires.ts"
import type { Installed, Link } from "./requires.ts"
import { contractOf, forbiddenWords, jsonSchemaOf } from "./schemas.ts"

export interface BuiltFile { readonly path: string; readonly purpose: "logic" | "view" | "style" | "asset" }
export interface BuiltView { readonly web: string; readonly shared?: string; readonly style?: string; readonly react?: string; readonly html: boolean }
export interface DescribeInput {
  readonly plugin: Plugin
  /** `Object.entries` of the modules `contract.ts` and `state.ts`, joined. */
  readonly definitions: readonly (readonly [exportName: string, value: unknown])[]
  readonly identity: { readonly version: string; readonly title: string; readonly icon?: string; readonly publisher?: string; readonly builtWith: string }
  readonly fileOf: (load: () => Promise<unknown>) => string | undefined
  readonly viewOf: (load: () => Promise<unknown>) => BuiltView | undefined
  /** Contract packages of other plugins. */
  readonly installed: readonly Installed[]
  readonly environment: readonly string[]
  readonly files: Manifest["files"]
  /** 64 hex characters of the SHA-256 of a text. */
  readonly sha256: (text: string) => string
}
export type DescribeResult =
  | { readonly ok: true; readonly manifest: Manifest }
  | { readonly ok: false; readonly problems: readonly Problem[] }

interface Scope {
  readonly input: DescribeInput
  readonly definitions: ReadonlyMap<string, Definition>
  readonly names: ReadonlyMap<Definition, string>
  readonly report: (code: ProblemCode, at: string, message: string) => void
}
/** One need as written: the limit, and the object that was needed. */
interface Use { readonly use: NeedUse; readonly source: Described; readonly contribution?: string }

const isOwn = (scope: Scope, id: string): boolean => id.startsWith(`${scope.input.plugin.id}/`)

const collect = (input: DescribeInput, report: Scope["report"]): Scope => {
  const definitions = new Map<string, Definition>()
  const names = exportNames(input.definitions)
  const scope = { input, definitions, names, report }
  for (const definition of names.keys()) {
    const { id, renamedFrom = [] } = definition
    const known = definitions.get(id)
    if (known !== undefined && known !== definition) report("duplicate-id", id, `two definitions have the ID "${id}"`)
    for (const name of [id, ...renamedFrom].filter((name) => !isOwn(scope, name))) {
      report("foreign-name", id, `"${name}" is outside the namespace of the plugin`)
    }
    definitions.set(id, definition)
  }
  return scope
}

const exported = (scope: Scope, definition: Definition) => ({ id: definition.id, exportName: scope.names.get(definition) ?? "" })

/** A referred definition of this plugin has to be the exported object. */
const checkReferred = (scope: Scope, at: string, referred: Described): void => {
  if (referred.kind === "settings") {
    const registered: unknown = scope.input.plugin.settings
    if (referred !== registered) scope.report("not-exported", at, "the needed settings are not the registered ones")
    return
  }
  if (!isDefinition(referred) || !isOwn(scope, referred.id)) return
  const exported = scope.definitions.get(referred.id)
  if (exported === undefined) scope.report("not-exported", at, `"${referred.id}" is not exported`)
  else if (exported !== referred) scope.report("duplicate-id", referred.id, `two definitions have the ID "${referred.id}"`)
}

const checkUse = (scope: Scope, at: string, { use, source }: Use): void => {
  checkReferred(scope, at, source)
  const needed = source as Needed
  if (needed.kind === "capability" && needed.only?.required === true && use.only === undefined) {
    scope.report("open-capability", at, `"${use.id}" is open-ended and has no limit`)
  }
}

const touchesObject = ({ kind, object }: Needed): boolean =>
  (kind === "capability" && object !== undefined) || (kind === "operation" && Array.isArray(object))

/** Code that answers without a person choosing has to say which object it touches. */
const checkObject = (scope: Scope, at: string, { use, source }: Use): void => {
  if (touchesObject(source as Needed) && use.on === undefined) {
    scope.report("need-without-object", at, `"${use.id}" touches an object and does not say which`)
  }
}

const checkAction = (scope: Scope, at: string, { action, refs }: DescribedContribution): void => {
  const target = refs.at(0)
  // Everybody may add to a place and observe an event; the other actions need the word of the owner.
  if (action === "add" || !isDefinition(target) || (target.kind !== "operation" && target.kind !== "item")) return
  if (action === "handle" && isOwn(scope, target.id)) return
  if (!(target.allow as readonly string[]).includes(action)) {
    scope.report("action-not-allowed", at, `"${target.id}" does not allow "${action}"`)
  }
}

// A call names a contribution or a definition by its ID alone; only the `add` of an item shares one on purpose.
const checkName = (scope: Scope, at: string, { action, refs }: DescribedContribution): void => {
  const definition = scope.definitions.get(at)
  if (definition === undefined || (action === "add" && definition.kind === "item" && refs.includes(definition))) return
  scope.report("duplicate-id", at, `a contribution and a definition have the ID "${at}"`)
}

const sortedUses = (uses: readonly NeedUse[]): readonly NeedUse[] => {
  const key = (use: NeedUse): string => {
    const data: Json = JSON.parse(JSON.stringify(use))
    return canonicalJson(data)
  }
  return byId(uses.toSorted((left, right) => (key(left) < key(right) ? -1 : 1)))
}

const sourced = (uses: readonly DescribedUse[], contribution: string): readonly Use[] =>
  uses.map(({ use, of }) => ({ use, source: of, contribution }))

const viewOf = (scope: Scope, at: string, { load, styles, components }: DescribedView): readonly ManifestView[] => {
  const built = scope.input.viewOf(load)
  if (built === undefined) {
    scope.report("unknown-loader", at, "a view has no built files")
    return []
  }
  const { web, shared, style, react, html } = built
  return [{
    web, styles, html,
    ...(components === undefined ? {} : { components }),
    ...(shared === undefined ? {} : { shared }),
    ...(style === undefined ? {} : { style }),
    ...(react === undefined ? {} : { react }),
  }]
}

const fileOf = (scope: Scope, at: string, load: () => Promise<unknown>): { readonly file?: string } => {
  const file = scope.input.fileOf(load)
  if (file === undefined) scope.report("unknown-loader", at, "the file to run has no built file")
  return file === undefined ? {} : { file }
}

const contributionOf = (scope: Scope, described: DescribedContribution): ManifestContribution => {
  const { name, action, target, fields, uses, refs, load, views, input } = described
  const id = `${scope.input.plugin.id}/${name}`
  for (const referred of refs) checkReferred(scope, id, referred)
  const answers = refs.at(0)?.kind === "operation" && (action === "handle" || action === "replace")
  for (const use of sourced(uses, id)) {
    checkUse(scope, id, use)
    if (answers) checkObject(scope, id, use)
  }
  checkAction(scope, id, described)
  checkName(scope, id, described)
  return {
    id, action, target, fields,
    uses: sortedUses(uses.map(({ use }) => use)),
    ...(load === undefined ? {} : fileOf(scope, id, load)),
    ...(views === undefined ? {} : { views: views.flatMap((view) => viewOf(scope, id, view)) }),
    ...(input === undefined ? {} : { input }),
  }
}

// A foreign definition is a problem of its own, so there is no manifest that could list it.
const listed = <K extends Definition["kind"]>(scope: Scope, kind: K): readonly Extract<Definition, { kind: K }>[] =>
  byId([...scope.definitions.values()].filter((definition): definition is Extract<Definition, { kind: K }> => definition.kind === kind))

const innerUses = (scope: Scope): readonly Use[] => listed(scope, "operation").flatMap(({ id, uses, of }) =>
  uses.map((use, index) => {
    const source = of.at(index) as Needed
    checkUse(scope, id, { use, source })
    checkObject(scope, id, { use, source })
    return { use, source }
  }))

const needsOf = (scope: Scope, uses: readonly Use[]): readonly ManifestNeed[] => {
  const needed = uses.filter(({ source }) => source.kind !== "settings" && source.kind !== "settings-contract")
  return sorted(needed.map(({ use }) => use.id)).flatMap((id) => {
    const same = needed.filter(({ use }) => use.id === id)
    const first = same.at(0)
    if (first === undefined) return []
    const optional = same.every(({ use }) => use.optional === true)
    const contract = contractOf(scope.input.sha256, first.source as Needed)
    if (same.some(({ source }) => contractOf(scope.input.sha256, source as Needed) !== contract)) {
      scope.report("duplicate-id", id, `two needed contracts have the ID "${id}"`)
    }
    return [{ id, contract, ...(optional ? { optional: true as const } : {}) }]
  })
}

const linksOf = (contributions: readonly ManifestContribution[], uses: readonly Use[]): readonly Link[] => [
  ...contributions.map(({ id, target }) => ({ id: target, optional: false, contribution: id })),
  ...uses.filter(({ source }) => definitionKinds.includes(source.kind)).map(({ use, contribution }) =>
    ({ id: use.id, optional: use.optional === true, ...(contribution === undefined ? {} : { contribution }) })),
]

const schemaOf = (scope: Scope, at: string, schema: unknown) => {
  const copy = jsonSchemaOf(schema)
  for (const word of forbiddenWords(copy)) scope.report("schema-not-allowed", at, `a schema uses "${word}"`)
  return copy
}

const operationOf = (scope: Scope, operation: OperationDefinition): ManifestOpens["operations"][number] => {
  const { id, input, output, allow, uses, object, readOnly, long, raise, onWrapError } = operation
  return {
    ...exported(scope, operation), ...renamed(operation), input: schemaOf(scope, id, input), output: schemaOf(scope, id, output),
    allow, uses: sortedUses(uses),
    ...(object === undefined ? {} : { object }),
    ...(readOnly === undefined ? {} : { readOnly }),
    ...(long === undefined ? {} : { long }),
    ...(raise === undefined ? {} : { raise }),
    ...(onWrapError === undefined ? {} : { onWrapError }),
  }
}

const placedOf = (scope: Scope, at: string, { place, input, at: ways }: PlaceDefinition) =>
  ({ kind: place, input: schemaOf(scope, at, input), ...(ways === undefined ? {} : { at: ways }) })

const opensOf = (scope: Scope): ManifestOpens => ({
  places: listed(scope, "place").map((definition) =>
    ({ ...exported(scope, definition), ...renamed(definition), ...placedOf(scope, definition.id, definition) })),
  items: listed(scope, "item").map((definition) =>
    ({ ...exported(scope, definition), ...renamed(definition), place: definition.on, ...placedOf(scope, definition.id, definition.of), allow: definition.allow })),
  operations: listed(scope, "operation").map((definition) => operationOf(scope, definition)),
  events: listed(scope, "event").map((definition) =>
    ({ ...exported(scope, definition), ...renamed(definition), data: schemaOf(scope, definition.id, definition.data), ...objectOf(definition.object) })),
})

const stepsOf = (scope: Scope, { id, keep, steps = {} }: StateDefinition): Pick<ManifestState, "steps"> => {
  const entries = Object.entries(steps)
  if (entries.length === 0) return {}
  if (keep === "session") {
    scope.report("step-not-allowed", id, "a state with keep \"session\" has steps")
    return {}
  }
  return { steps: entries.map(([name, load]) => ({ name, file: fileOf(scope, id, load).file ?? "" })) }
}

const stateOf = (scope: Scope, state: StateDefinition): ManifestState => {
  const { id, key, value, initial, keep, object, allow } = state
  return {
    id, ...(isOpened(state) ? exported(scope, state) : {}), ...renamed(state), value: schemaOf(scope, id, value), initial, keep, for: state.for, allow,
    ...(key === undefined ? {} : { key: schemaOf(scope, id, key) }),
    ...objectOf(object),
    ...stepsOf(scope, state),
  }
}

const settingOf = (scope: Scope, setting: SettingDescriptor): ManifestSetting => {
  const { kind, name, title, sendTo = [], schema, default: initial = null } = setting
  return kind === "secret"
    ? { kind: "secret", name, title, sendTo, for: setting.for }
    : { kind: "value", name, title, schema: schemaOf(scope, name, schema), default: initial, for: setting.for }
}

const settingsOf = (scope: Scope): readonly ManifestSetting[] => {
  const registered = scope.input.plugin.settings as { readonly s?: Readonly<Record<string, SettingDescriptor>> } | undefined
  const settings = registered?.s ?? {}
  const byName = new Map(Object.entries(settings))
  return sorted(byName.keys()).flatMap((name) => {
    const setting = byName.get(name)
    return setting === undefined ? [] : [settingOf(scope, setting)]
  })
}

const publicSettingsOf = (scope: Scope): Manifest["publicSettings"] => {
  const registered = scope.input.plugin.settings as { readonly s?: Readonly<Record<string, SettingDescriptor>> } | undefined
  const fields: ManifestPublicSetting[] = []
  for (const [name, setting] of Object.entries(registered?.s ?? {}).toSorted(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)) {
    if (setting.publicType !== true) continue
    if (setting.kind === "secret") { fields.push({ kind: "secret", name }); continue }
    const refuse = (): void => scope.report("settings-projection-unsupported", name, "the published setting type is not a safe exact structural type")
    if (!isPublicSettingSource(setting.schema)) { refuse(); continue }
    let schema: JsonSchema
    try { schema = jsonSchemaOf(setting.schema) } catch { refuse(); continue }
    if (!isPublicSettingSchema(schema)) { refuse(); continue }
    fields.push({ kind: "value", name, schema })
  }
  return fields.length === 0 ? undefined : { format: 1, fields }
}

const identityOf = ({ identity: { version, title, icon, publisher, builtWith } }: DescribeInput) => ({
  version, title, builtWith,
  ...(icon === undefined ? {} : { icon }),
  ...(publisher === undefined ? {} : { publisher }),
})

const manifestOf = (scope: Scope): Manifest => {
  const { plugin, installed, environment, files } = scope.input
  const publicSettings = publicSettingsOf(scope)
  const contributes = byId(plugin.contributes.map((described) => contributionOf(scope, described)))
  const uses = [
    ...plugin.contributes.flatMap(({ name, uses }) => sourced(uses, `${plugin.id}/${name}`)),
    ...plugin.contributes.flatMap(({ action, target, refs, name }): readonly Use[] => {
      const source = refs.at(0)
      return action === "collect" && source !== undefined ? [{ use: { id: target }, source, contribution: `${plugin.id}/${name}` }] : []
    }),
    ...innerUses(scope),
  ]
  return {
    format: 1, id: plugin.id, ...identityOf(scope.input), contributes,
    needs: needsOf(scope, uses),
    opens: opensOf(scope),
    requires: requiresOf(plugin.id, installed, linksOf(contributes, uses)),
    state: listed(scope, "state").map((state) => stateOf(scope, state)),
    settings: settingsOf(scope),
    ...(publicSettings === undefined ? {} : { publicSettings }),
    environment: [...environment],
    files: files.map((file) => ({ ...file })),
  }
}

/** Builds the manifest from the description of a plugin. No file of the plugin is loaded. */
export function describePlugin(input: DescribeInput): DescribeResult {
  const problems: Problem[] = []
  const scope = collect(input, (code, at, message) => problems.push(problem(code, at, message)))
  checkExportNames(scope.names, scope.report)
  const manifest = manifestOf(scope)
  return problems.length === 0 ? { ok: true, manifest } : { ok: false, problems: sortProblems(problems) }
}
