import { installationOf } from "../../../src/features/installations/testing/installation.ts"
import type { Manifest, ManifestContribution } from "@extension-foundation/core"
import { declareModule } from "@get-modular/assembly"
import { required } from "@get-modular/core"
import { effectFor, group, implement } from "@get-modular/effect"
import { Context, Effect } from "effect"
import { RelationGraphContract } from "../../../src/features/relation-graph/composition/relation-graph.contracts.ts"
import type { RelationGraphPorts } from "../../../src/features/relation-graph/composition/relation-graph.contracts.ts"
import { relationGraphGroup } from "../../../src/features/relation-graph/composition/relation-graph.group.ts"
import type { RelationGraph, Relations } from "../../../src/features/relation-graph/contracts/relation-graph.ts"
import type { ActivePlugin } from "../../../src/features/actions/index.ts"
import type { Choices } from "../../../src/features/installations/index.ts"

const rootDeclaration = declareModule({
  moduleId: "extension-foundation/host/test-root",
  implementationId: "extension-foundation/host/test-root/default",
  owner: { authority: "extension-foundation", path: ["host"] },
  provides: [],
  slots: [RelationGraphContract.slot("graph", required())],
})

export const prepareFeature = () => {
  const root = implement<RelationGraphPorts>()(rootDeclaration, (dependencies) =>
    Effect.succeed({ instance: dependencies, capabilities: {} }),
  )
  return effectFor<RelationGraphPorts>().prepare({
    profileId: "extension-foundation/host/relation-graph/test",
    modules: [group("extension-foundation/host/test", [relationGraphGroup, root])],
    roots: { feature: root },
  })
}

export class Roots extends Context.Service<Roots, { readonly feature: { readonly graph: RelationGraph } }>()("test/Roots") {}

/** Runs the program over the built module, inside one module lifetime. */
export const withGraph = async <A, E>(program: (graph: RelationGraph) => Effect.Effect<A, E>): Promise<A> => {
  const result = await prepareFeature()
  if (result.status !== "prepared") {
    throw new Error(JSON.stringify(result))
  }
  return Effect.runPromise(
    Effect.provide(
      Effect.flatMap(Roots, ({ feature }) => program(feature.graph)),
      result.prepared.layer(Roots),
    ),
  )
}

export const noChoices: Choices = { revision: 0, picked: {}, order: {} }

export const active = (manifest: Manifest): ActivePlugin => ({
  manifest,
  installation: installationOf({
    key: { area: "team", plugin: manifest.id },
    revision: 1,
    version: manifest.version,
    digest: `sha256:${manifest.id}`,
    source: "file:x",
    enabled: true,
    runsAs: { kind: "person", id: "alice" },
  }),
})

export const build = (plugins: readonly Manifest[], choices: Choices = noChoices): Promise<Relations> =>
  withGraph((graph) => graph.build(plugins.map(active), choices))

export const plugin = (id: string, extra: Partial<Manifest> = {}): Manifest => ({
  format: 1,
  id,
  version: "1.0.0",
  title: id,
  builtWith: "0.0.0",
  contributes: [],
  needs: [],
  opens: { places: [], items: [], operations: [], events: [] },
  requires: [],
  state: [],
  settings: [],
  environment: [],
  files: [],
  ...extra,
})

export const requires = (target: string, optional = false): Manifest["requires"][number] => ({
  plugin: target,
  range: ">=1.0.0",
  contributions: [],
  optional,
})

export const adds = (id: string, place: string): ManifestContribution => ({
  id,
  action: "add",
  target: place,
  fields: {},
  uses: [],
})

export const places = (...ids: readonly string[]): Manifest["opens"] => ({
  places: ids.map((id) => ({ id, exportName: id.slice(id.lastIndexOf("/") + 1), kind: "tab", input: {} })),
  items: [],
  operations: [],
  events: [],
})
