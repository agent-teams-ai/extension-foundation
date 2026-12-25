import { isDescribed } from "../contract/index.ts"
import type { Described, DescribedContribution, DescribedUse, DescribedView, OpAllow, Plugin } from "../contract/index.ts"
import type {
  EffectKind, Json, Manifest, ManifestContribution, ManifestNeed, ManifestObject, ManifestOpens, ManifestSetting,
  ManifestState, ManifestView, NeedUse, Problem,
} from "../manifest/index.ts"
import { byId, problem, sorted, sortProblems } from "./problems.ts"
import type { ProblemCode } from "./problems.ts"
import { requiresOf } from "./requires.ts"
import type { Installed, Link } from "./requires.ts"
import { fingerprint, forbiddenWords, jsonSchemaOf } from "./schemas.ts"

export interface BuiltFile { readonly path: string; readonly purpose: "logic" | "view" | "style" | "asset" }
export interface BuiltView { readonly web: string; readonly shared?: string; readonly style?: string; readonly react?: string; readonly html: boolean }
export interface DescribeInput {
  readonly plugin: Plugin
  /** Every export of `contract.ts` and `state.ts`. */
  readonly definitions: readonly unknown[]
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

interface Named extends Described { readonly id: string; readonly renamedFrom?: readonly string[] }
interface PlaceDefinition extends Named { readonly kind: "place"; readonly place: string; readonly input: unknown }
interface ItemDefinition extends Named { readonly kind: "item"; readonly on: string; readonly allow: readonly ("change" | "replace")[] }
interface OperationDefinition extends Named {
  readonly kind: "operation"; readonly input: unknown; readonly output: unknown; readonly allow: readonly OpAllow[]
  readonly uses: readonly NeedUse[]; readonly of: readonly Described[]; readonly object?: "none" | readonly string[]
  readonly readOnly?: true; readonly long?: true; readonly onWrapError?: "stop"
  readonly raise?: { readonly effect?: "change" | "send" | "run"; readonly importance?: "important" }
}
interface EventDefinition extends Named { readonly kind: "event"; readonly data: unknown; readonly object?: ManifestObject }
interface StateDefinition extends Named {
  readonly kind: "state"; readonly key?: unknown; readonly value: unknown; readonly initial: Json
  readonly keep: "always" | "session"; readonly for: "person" | "object" | "everyone"
  readonly object?: ManifestObject; readonly allow: readonly "read"[]
}
type Definition = PlaceDefinition | ItemDefinition | OperationDefinition | EventDefinition | StateDefinition
/** What a need points to: a capability, an operation, a readable state or the settings of the plugin. */
interface Needed extends Named {
  readonly input?: unknown; readonly output?: unknown; readonly effect?: EffectKind
  readonly key?: unknown; readonly value?: unknown; readonly object?: unknown; readonly only?: { readonly required?: true }
}
interface SettingDescriptor extends Described {
  readonly name: string; readonly title: string; readonly for: "person" | "everyone"
  readonly sendTo?: readonly (string | { readonly setting: string })[]; readonly schema?: unknown; readonly default?: Json
}
interface Scope {
  readonly input: DescribeInput
  readonly definitions: ReadonlyMap<string, Definition>
  readonly report: (code: ProblemCode, at: string, message: string) => void
}
/** One need as written: the limit, and the object that was needed. */
interface Use { readonly use: NeedUse; readonly source: Described; readonly contribution?: string }

const definitionKinds: readonly string[] = ["place", "item", "operation", "event", "state"]
const isDefinition = (value: unknown): value is Definition => isDescribed(value) && definitionKinds.includes(value.kind)
const isOwn = (scope: Scope, id: string): boolean => id.startsWith(`${scope.input.plugin.id}/`)

const collect = (input: DescribeInput, report: Scope["report"]): Scope => {
  const definitions = new Map<string, Definition>()
  const scope = { input, definitions, report }
  for (const definition of input.definitions.filter(isDefinition)) {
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
  const key = (use: NeedUse): string => JSON.stringify(use)
  return byId(uses.toSorted((left, right) => (key(left) < key(right) ? -1 : 1)))
}

const sourced = (uses: readonly DescribedUse[], contribution: string): readonly Use[] =>
  uses.map(({ use, of }) => ({ use, source: of, contribution }))

const viewOf = (scope: Scope, at: string, { load, styles }: DescribedView): readonly ManifestView[] => {
  const built = scope.input.viewOf(load)
  if (built === undefined) {
    scope.report("unknown-loader", at, "a view has no built files")
    return []
  }
  const { web, shared, style, react, html } = built
  return [{
    web, styles, html,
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
  for (const use of sourced(uses, id)) checkUse(scope, id, use)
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
    if (source.kind === "capability" && source.object !== undefined && use.on === undefined) {
      scope.report("need-without-object", id, `"${use.id}" touches an object and does not say which`)
    }
    return { use, source }
  }))

const contractOf = (scope: Scope, source: Described): string => {
  const { kind, input, output, effect, key, value } = source as Needed
  // A readable state is read like a capability that takes the key and gives the value.
  const shape = kind === "state" ? { input: key ?? {}, output: value, effect: "read" as const } : { input, output }
  return fingerprint(scope.input.sha256, effect === undefined ? shape : { ...shape, effect })
}

const needsOf = (scope: Scope, uses: readonly Use[]): readonly ManifestNeed[] => {
  const needed = uses.filter(({ source }) => source.kind !== "settings")
  return sorted(needed.map(({ use }) => use.id)).flatMap((id) => {
    const same = needed.filter(({ use }) => use.id === id)
    const first = same.at(0)
    if (first === undefined) return []
    const optional = same.every(({ use }) => use.optional === true)
    return [{ id, contract: contractOf(scope, first.source), ...(optional ? { optional: true as const } : {}) }]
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

const renamed = ({ renamedFrom }: Named) => (renamedFrom === undefined ? {} : { renamedFrom: [...renamedFrom] })

const operationOf = (scope: Scope, operation: OperationDefinition): ManifestOpens["operations"][number] => {
  const { id, input, output, allow, uses, object, readOnly, long, raise, onWrapError } = operation
  return {
    id, ...renamed(operation), input: schemaOf(scope, id, input), output: schemaOf(scope, id, output),
    allow, uses: sortedUses(uses),
    ...(object === undefined ? {} : { object }),
    ...(readOnly === undefined ? {} : { readOnly }),
    ...(long === undefined ? {} : { long }),
    ...(raise === undefined ? {} : { raise }),
    ...(onWrapError === undefined ? {} : { onWrapError }),
  }
}

const objectOf = (object: ManifestObject | undefined): { readonly object?: ManifestObject } => {
  if (object === undefined) return {}
  const { type, id, revision } = object
  return { object: { id, ...(type === undefined ? {} : { type }), ...(revision === undefined ? {} : { revision }) } }
}

const opensOf = (scope: Scope): ManifestOpens => ({
  places: listed(scope, "place").map((definition) =>
    ({ id: definition.id, ...renamed(definition), kind: definition.place, input: schemaOf(scope, definition.id, definition.input) })),
  items: listed(scope, "item").map((definition) =>
    ({ id: definition.id, ...renamed(definition), place: definition.on, allow: definition.allow })),
  operations: listed(scope, "operation").map((definition) => operationOf(scope, definition)),
  events: listed(scope, "event").map((definition) =>
    ({ id: definition.id, ...renamed(definition), data: schemaOf(scope, definition.id, definition.data), ...objectOf(definition.object) })),
})

const stateOf = (scope: Scope, state: StateDefinition): ManifestState => {
  const { id, key, value, initial, keep, object, allow } = state
  return {
    id, ...renamed(state), value: schemaOf(scope, id, value), initial, keep, for: state.for, allow,
    ...(key === undefined ? {} : { key: schemaOf(scope, id, key) }),
    ...objectOf(object),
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

const identityOf = ({ identity: { version, title, icon, publisher, builtWith } }: DescribeInput) => ({
  version, title, builtWith,
  ...(icon === undefined ? {} : { icon }),
  ...(publisher === undefined ? {} : { publisher }),
})

const manifestOf = (scope: Scope): Manifest => {
  const { plugin, installed, environment, files } = scope.input
  const contributes = byId(plugin.contributes.map((described) => contributionOf(scope, described)))
  const uses = [
    ...plugin.contributes.flatMap(({ name, uses }) => sourced(uses, `${plugin.id}/${name}`)),
    ...innerUses(scope),
  ]
  return {
    format: 1, id: plugin.id, ...identityOf(scope.input), contributes,
    needs: needsOf(scope, uses),
    opens: opensOf(scope),
    requires: requiresOf(plugin.id, installed, linksOf(contributes, uses)),
    state: listed(scope, "state").map((state) => stateOf(scope, state)),
    settings: settingsOf(scope),
    environment: [...environment],
    files: files.map((file) => ({ ...file })),
  }
}

/** Builds the manifest from the description of a plugin. No file of the plugin is loaded. */
export function describePlugin(input: DescribeInput): DescribeResult {
  const problems: Problem[] = []
  const scope = collect(input, (code, at, message) => problems.push(problem(code, at, message)))
  const manifest = manifestOf(scope)
  return problems.length === 0 ? { ok: true, manifest } : { ok: false, problems: sortProblems(problems) }
}
