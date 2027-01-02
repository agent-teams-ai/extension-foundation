import { installationOf } from "../../../src/features/installations/testing/installation.ts"
import { readFileSync } from "node:fs"
import type {
  DescribedCapability, Manifest, ManifestContribution, ManifestOperation, ManifestSetting, ManifestState, NeedUse,
} from "@extension-foundation/core"
import { manifestSchema } from "@extension-foundation/core"
import { declareModule } from "@get-modular/assembly"
import { required } from "@get-modular/core"
import { effectFor, group, implement } from "@get-modular/effect"
import { Context, Effect } from "effect"
import { Value } from "typebox/value"
import type { CapabilityInfo } from "../../../src/features/access/contracts/capabilities.ts"
import type { ActivePlugin } from "../../../src/features/actions/index.ts"
import type { Choices } from "../../../src/features/installations/index.ts"
import {
  CapabilitiesContract,
  PermissionSummaryContract,
} from "../../../src/features/permission-summary/composition/permission-summary.contracts.ts"
import type { PermissionSummaryPorts } from "../../../src/features/permission-summary/composition/permission-summary.contracts.ts"
import { permissionSummaryGroup } from "../../../src/features/permission-summary/composition/permission-summary.group.ts"
import type { PermissionItem, PermissionSummary } from "../../../src/features/permission-summary/index.ts"

export const capability = (id: string, extra: Partial<CapabilityInfo> = {}): CapabilityInfo => ({
  id, effect: "read", input: { type: "object" }, output: { type: "object" }, contract: "c", ...extra,
} satisfies DescribedCapability)

export const operation = (id: string, extra: Partial<ManifestOperation> = {}): ManifestOperation => ({
  id, exportName: id.replaceAll(/[^a-z]/gu, "_"), input: { type: "object" }, output: { type: "object" },
  allow: ["handle", "check", "wrap", "observe", "replace"], uses: [], object: "none", ...extra,
})

export const contribution = (
  id: string, action: ManifestContribution["action"], target: string, uses: readonly (string | NeedUse)[] = [],
): ManifestContribution => ({
  id, action, target, fields: {}, uses: uses.map((use) => (typeof use === "string" ? { id: use } : use)),
})

export const state = (id: string, extra: Partial<ManifestState> = {}): ManifestState => ({
  id, value: { type: "string" }, initial: "", keep: "always", for: "person", allow: [], ...extra,
})

export const manifest = (
  id: string,
  parts: {
    readonly contributes?: readonly ManifestContribution[]
    readonly operations?: readonly ManifestOperation[]
    readonly state?: readonly ManifestState[]
    readonly settings?: readonly ManifestSetting[]
  } = {},
): Manifest => ({
  format: 1, id, version: "1.0.0", title: id, builtWith: "0.2.0",
  contributes: parts.contributes ?? [], needs: [],
  opens: { places: [], items: [], operations: parts.operations ?? [], events: [] },
  requires: [], state: parts.state ?? [], settings: parts.settings ?? [], environment: [], files: [],
})

const isManifest = (value: unknown): value is Manifest => Value.Check(manifestSchema, value)

export const fixture = (name: string): Manifest => {
  const url = new URL(`../../../../core/test/features/manifest/${name}.manifest.json`, import.meta.url)
  const value: unknown = JSON.parse(readFileSync(url, "utf8"))
  if (!isManifest(value)) {
    throw new Error(`${name} is not a manifest`)
  }
  return value
}

export const noChoices: Choices = { revision: 0, picked: {}, order: {} }

export const active = (value: Manifest): ActivePlugin => ({
  manifest: value,
  installation: installationOf({
    key: { area: "team", plugin: value.id }, revision: 1, version: value.version,
    digest: `sha256:${value.id}`, source: "file:x", enabled: true, runsAs: { kind: "person", id: "alice" },
  }),
})

const owner = { authority: "extension-foundation", path: ["host"] }
const capabilitiesDeclaration = declareModule({
  moduleId: "extension-foundation/host/capabilities", implementationId: "extension-foundation/host/capabilities/memory",
  owner, provides: [CapabilitiesContract.provide()], slots: [],
})
const rootDeclaration = declareModule({
  moduleId: "extension-foundation/host/test-root", implementationId: "extension-foundation/host/test-root/default",
  owner, provides: [], slots: [PermissionSummaryContract.slot("summary", required())],
})

export class Roots extends Context.Service<Roots, { readonly feature: { readonly summary: PermissionSummary } }>()(
  "test/permission-summary/Roots",
) {}

export const prepareFeature = (list: readonly CapabilityInfo[]) => {
  const capabilities = { list: () => list, run: () => Promise.resolve(null) }
  const host = implement<PermissionSummaryPorts>()(capabilitiesDeclaration, () =>
    Effect.succeed({
      instance: capabilities,
      capabilities: { "extension-foundation/host/capabilities": capabilities },
    }),
  )
  const root = implement<PermissionSummaryPorts>()(rootDeclaration, (dependencies) =>
    Effect.succeed({ instance: dependencies, capabilities: {} }),
  )
  return effectFor<PermissionSummaryPorts>().prepare({
    profileId: "extension-foundation/host/permission-summary/test",
    modules: [group("extension-foundation/host/test", [host, permissionSummaryGroup, root])],
    roots: { feature: root },
  })
}

/** Runs the program over the built module, inside one module lifetime. */
export const withSummary = async <A, E>(
  list: readonly CapabilityInfo[],
  program: (summary: PermissionSummary) => Effect.Effect<A, E>,
): Promise<A> => {
  const result = await prepareFeature(list)
  if (result.status !== "prepared") {
    throw new Error(JSON.stringify(result))
  }
  return Effect.runPromise(
    Effect.provide(Effect.flatMap(Roots, ({ feature }) => program(feature.summary)), result.prepared.layer(Roots)),
  )
}

export const summarize = (
  list: readonly CapabilityInfo[], manifests: readonly Manifest[], choices: Choices = noChoices,
) => withSummary(list, (summary) => Effect.sync(() => summary.of(manifests.map(active), choices)))

export const flowsOf = (items: readonly PermissionItem[] | undefined) =>
  (items ?? []).filter((item) => item.kind === "flow")
