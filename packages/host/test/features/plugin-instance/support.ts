import { installationOf } from "../../../src/features/installations/testing/installation.ts"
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
import { CallFailed } from "../../../src/features/plugin-instance/index.ts"
import type { Cause, Invocation, PluginFiles, PluginInstance, PluginPorts, RootLease } from "../../../src/features/plugin-instance/index.ts"
export const installation = () => installationOf({
  key: { area: "w1", plugin: "acme/projects" },
  revision: 1,
  version: "1.0.0",
  digest: "sha256:acme/projects",
  source: "test",
  enabled: true,
  runsAs: { kind: "person" as const, id: "ann" },
})

export const manifest = (contributes: readonly ManifestContribution[]): Manifest => ({
  format: 1,
  id: "acme/projects",
  version: "1.0.0",
  title: "Projects",
  builtWith: "0.2.0",
  contributes,
  needs: [],
  opens: { places: [], items: [], operations: [], events: [] },
  requires: [],
  state: [],
  settings: [],
  environment: [],
  files: [],
})

export const ports: PluginPorts = {
  call: () => Effect.die(new Error("unexpected call")),
  states: {
    invalidate: () => Effect.void,
    resolve: () => Effect.die(new Error("unexpected resolve")),
    read: () => Effect.die(new Error("unexpected read")),
    write: () => Effect.die(new Error("unexpected write")),
    watch: () => Effect.die(new Error("unexpected watch")),
    removeAll: () => Effect.die(new Error("unexpected removeAll")),
    objectOf: () => Effect.die(new Error("unexpected objectOf")),
    moveObject: () => Effect.die(new Error("unexpected moveObject")),
  },
  readForeign: () => Effect.die(new Error("unexpected readForeign")),
  settings: () => Effect.die(new Error("unexpected settings")),
}

/** Reads a foreign state as the Host does without permissions: straight from `states`. */
const readFrom = (states: PluginPorts["states"]): PluginPorts["readForeign"] => (_caller, state, itemKey, cause) => {
  const ref = {
    key: { area: installation().key.area, plugin: state.split("/").slice(0, 2).join("/") },
    state,
    subject: cause.subject,
    ...(itemKey === undefined ? {} : { itemKey }),
  }
  return states.read(ref).pipe(
    Effect.map(({ value }) => value),
    Effect.mapError(() => new CallFailed({ code: "failed", retry: "never" })),
  )
}

/** A barrier: `entered` resolves when code reaches it, `release` lets the code through. */
export function barrier() {
  const entered = Promise.withResolvers<void>()
  const open = Promise.withResolvers<void>()
  return {
    entered: Effect.promise(() => entered.promise),
    release: () => open.resolve(),
    wait: async () => {
      entered.resolve()
      await open.promise
    },
    block: Effect.suspend(() => {
      entered.resolve()
      return Effect.promise(() => open.promise)
    }),
  }
}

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
  exportName: "list",
  input: {},
  output: {},
  allow: ["handle"],
  uses,
})

export interface Given {
  readonly installation?: ReturnType<typeof installation>
  readonly contributes?: readonly ManifestContribution[]
  readonly operations?: readonly ManifestOperation[]
  readonly run?: unknown
  readonly load?: PluginFiles["load"]
  readonly ports?: Partial<PluginPorts>
}

const manifestOf = (given: Given): Manifest => {
  const base = manifest(given.contributes ?? [contribution()])
  return { ...base, id: given.installation?.key.plugin ?? base.id, opens: { ...base.opens, operations: given.operations ?? [operation([])] } }
}

const filesOf = (given: Given): PluginFiles => ({
  put: async () => {}, read: async () => { throw Object.assign(new Error("resource unavailable"), { code: "resource-unavailable" }) },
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
export async function rawInstanceOf(given: Given) {
  const prepared = await prepareFeature()
  if (prepared.status !== "prepared") {
    throw new Error("plugin-instance does not compose")
  }
  const inputs = {
    installation: { [InstallationContract.id]: given.installation ?? installation() },
    manifest: { [ManifestContract.id]: manifestOf(given) },
    ports: { [PluginPortsContract.id]: { ...ports, readForeign: readFrom(given.ports?.states ?? ports.states), ...given.ports } },
    files: { [PluginFilesContract.id]: filesOf(given) },
  }
  const built = await Effect.runPromise(
    Effect.scoped(Layer.build(prepared.prepared.layer(InstanceRoots, { inputs }))),
  )
  return Context.get(built, InstanceRoots).instance
}

export const why: Cause = { activity: "a1", root: "r1", depth: 2, deadline: 100, subject: { kind: "person", id: "ann" } }

/** A scoped proof fixture; production receives its proof from the actual native invoker. */
export const testLifetime = (identity = Object.freeze({})): RootLease => {
  let released = false
  return Object.freeze({
    identity,
    retain: () => {
      if (released) throw Object.assign(new Error("test root closed"), { code: "root-lifetime.closed" })
      return testLifetime(identity)
    },
    release: () => { released = true },
  })
}

export async function instanceOf(given: Given) {
  const raw = await rawInstanceOf(given)
  return {
    invoke: async (id: string, invocation: Invocation, cause: Cause, signal: AbortSignal) => {
      const lifetime = testLifetime()
      try { return await raw.invoke(id, { ...invocation, lifetime }, cause, signal) }
      finally { lifetime.release() }
    },
  }
}
