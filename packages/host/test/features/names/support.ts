import type {
  DescribedCapability, Manifest, ManifestContribution, ManifestOpens, ManifestOperation, ManifestSetting, NeedUse,
} from "@extension-foundation/core"
import { declareModule, input } from "@get-modular/assembly"
import { required } from "@get-modular/core"
import { effectFor, group, implement } from "@get-modular/effect"
import { Context, Effect } from "effect"
import {
  CapabilitiesContract,
  NamesContract,
  ApplicationCollectionsContract,
} from "../../../src/features/names/composition/names.contracts.ts"
import type { NamesPorts } from "../../../src/features/names/composition/names.contracts.ts"
import { namesGroup } from "../../../src/features/names/composition/names.group.ts"
import type { Names, NeedProblem } from "../../../src/features/names/index.ts"

export const schema = (...fields: readonly string[]) => ({
  type: "object", required: [...fields], properties: Object.fromEntries(fields.map((name) => [name, { type: "string" }])),
})

export const capability = (id: string, extra: Partial<DescribedCapability> = {}): DescribedCapability =>
  ({ id, effect: "read", input: schema("id"), output: schema(), contract: "c", ...extra })

export const operation = (id: string, extra: Partial<ManifestOperation> = {}): ManifestOperation => ({
  id, exportName: id.replaceAll(/[^a-z]/gu, "_"), input: schema("projectId", "title"), output: schema(), allow: [], uses: [], object: "none", ...extra,
})

export const contribution = (
  id: string, target: string, uses: readonly NeedUse[] = [], action: ManifestContribution["action"] = "add",
): ManifestContribution => ({ id, action, target, fields: {}, uses })

export const manifest = (
  id: string,
  parts: {
    readonly contributes?: readonly ManifestContribution[]
    readonly opens?: Partial<ManifestOpens>
    readonly settings?: readonly ManifestSetting[]
    readonly needs?: Manifest["needs"]
  } = {},
): Manifest => ({
  format: 1, id, version: "1.0.0", title: id, builtWith: "0.2.0",
  contributes: parts.contributes ?? [],
  needs: parts.needs ?? [],
  opens: { places: [], items: [], operations: [], events: [], ...parts.opens },
  requires: [], state: [], settings: parts.settings ?? [], environment: [], files: [],
})

const owner = { authority: "extension-foundation", path: ["host"] }
const capabilitiesDeclaration = declareModule({
  moduleId: "extension-foundation/host/capabilities", implementationId: "extension-foundation/host/capabilities/memory",
  owner, provides: [CapabilitiesContract.provide()], slots: [],
})
const rootDeclaration = declareModule({
  moduleId: "extension-foundation/host/test-root", implementationId: "extension-foundation/host/test-root/default",
  owner, provides: [], slots: [NamesContract.slot("names", required())],
})
const collectionsInput = input<NamesPorts>()(declareModule({
  moduleId: "extension-foundation/host/test-collections", implementationId: "extension-foundation/host/test-collections/input",
  owner, provides: [ApplicationCollectionsContract.provide()], slots: [],
}))

export class Roots extends Context.Service<Roots, { readonly feature: { readonly names: Names } }>()("test/names/Roots") {}

export const prepareFeature = (list: readonly DescribedCapability[]) => {
  const capabilities = { list: () => list, run: () => Promise.resolve(null) }
  const host = implement<NamesPorts>()(capabilitiesDeclaration, () =>
    Effect.succeed({ instance: capabilities, capabilities: { "extension-foundation/host/capabilities": capabilities } }))
  const root = implement<NamesPorts>()(rootDeclaration, (dependencies) =>
    Effect.succeed({ instance: dependencies, capabilities: {} }))
  return effectFor<NamesPorts>().prepare({
    profileId: "extension-foundation/host/names/test",
    modules: [host, group("extension-foundation/host/test", [namesGroup, root])],
    inputs: { collections: collectionsInput },
    roots: { feature: root },
  })
}

export const namesOf = async (list: readonly DescribedCapability[]): Promise<Names> => {
  const result = await prepareFeature(list)
  if (result.status !== "prepared") {
    throw new Error(JSON.stringify(result))
  }
  return Effect.runPromise(
    Effect.map(Roots, ({ feature }) => feature.names).pipe(Effect.provide(result.prepared.layer(Roots, { inputs: { collections: { "extension-foundation/host/application-collections": [] } } }))),
  )
}

export const found = (problems: readonly NeedProblem[]) => problems.map(({ code, at, need }) => [code, at, need])
