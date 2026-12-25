import type { Json, Manifest, ManifestContribution, ManifestOperation, NeedUse } from "@extension-foundation/core"
import { effectFor, input } from "@get-modular/effect"
import { Context, Effect, Layer } from "effect"
import {
  InstallationContract,
  ManifestContract,
  PluginFilesContract,
  PluginPortsContract,
} from "../../../src/features/plugin-instance/composition/plugin-instance.contracts.ts"
import type { PluginInstancePorts } from "../../../src/features/plugin-instance/composition/plugin-instance.contracts.ts"
import {
  filesInputDeclaration,
  installationInputDeclaration,
  manifestInputDeclaration,
  portsInputDeclaration,
} from "../../../src/features/plugin-instance/composition/plugin-instance.declaration.ts"
import { pluginInstanceModule } from "../../../src/features/plugin-instance/composition/plugin-instance.module.ts"
import type { Cause, PluginFiles, PluginInstance, PluginPorts } from "../../../src/features/plugin-instance/index.ts"
import { installation, manifest, ports } from "../running/support.ts"

export { barrier, cause, installation, manifest, ports } from "../running/support.ts"

/** What handler code of the tests sees; the Host builds it from `uses`. */
export interface Ctx {
  readonly [name: string]: unknown
  readonly notify: (input: Json) => Promise<Json>
  readonly call: (operation: { readonly op: string }, input: Json) => Promise<Json>
  readonly state: (state: { readonly id: string }, key?: Json) => {
    readonly read: () => Promise<Json>
    readonly set: (value: Json) => Promise<void>
    readonly update: (next: (current: Json) => Json) => Promise<Json>
  }
  readonly signal: AbortSignal
}

export const contribution = (
  change: Partial<ManifestContribution> & { readonly uses?: readonly NeedUse[] } = {},
): ManifestContribution => ({
  id: "acme/projects/c",
  action: "handle",
  target: "acme/projects/list",
  fields: {},
  uses: [],
  file: "logic/c.js",
  ...change,
})

export const operation = (uses: readonly NeedUse[]): ManifestOperation => ({
  id: "acme/projects/list",
  input: {},
  output: {},
  allow: ["handle"],
  uses,
})

export interface Given {
  readonly contributes?: readonly ManifestContribution[]
  readonly operations?: readonly ManifestOperation[]
  readonly run?: unknown
  readonly load?: PluginFiles["load"]
  readonly ports?: Partial<PluginPorts>
}

const manifestOf = (given: Given): Manifest => {
  const base = manifest(given.contributes ?? [contribution()])
  return { ...base, opens: { ...base.opens, operations: given.operations ?? [] } }
}

const filesOf = (given: Given): PluginFiles => ({
  put: async () => {},
  remove: async () => {},
  load: given.load ?? (async () => ({ run: given.run })),
})

class InstanceRoots extends Context.Service<InstanceRoots, { readonly instance: PluginInstance }>()("test/plugin-instance/Roots") {}

export const prepareFeature = () =>
  effectFor<PluginInstancePorts>().prepare({
    profileId: "test/plugin-instance",
    modules: [pluginInstanceModule],
    roots: { instance: pluginInstanceModule },
    inputs: {
      installation: input<PluginInstancePorts>()(installationInputDeclaration),
      manifest: input<PluginInstancePorts>()(manifestInputDeclaration),
      ports: input<PluginInstancePorts>()(portsInputDeclaration),
      files: input<PluginInstancePorts>()(filesInputDeclaration),
    },
  })

/** Builds one instance over its four inputs. */
export async function instanceOf(given: Given) {
  const prepared = await prepareFeature()
  if (prepared.status !== "prepared") {
    throw new Error("plugin-instance does not compose")
  }
  const inputs = {
    installation: { [InstallationContract.id]: installation() },
    manifest: { [ManifestContract.id]: manifestOf(given) },
    ports: { [PluginPortsContract.id]: { ...ports, ...given.ports } },
    files: { [PluginFilesContract.id]: filesOf(given) },
  }
  const built = await Effect.runPromise(
    Effect.scoped(Layer.build(prepared.prepared.layer(InstanceRoots, { inputs }))),
  )
  return Context.get(built, InstanceRoots).instance
}

export const why: Cause = { activity: "a1", root: "r1", depth: 2, deadline: 100, subject: { kind: "person", id: "ann" } }
