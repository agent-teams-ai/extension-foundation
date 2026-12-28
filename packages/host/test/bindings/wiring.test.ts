import assert from "node:assert/strict"
import test from "node:test"
import { declareModule, defineContract, type CapabilitiesOf, type FactoryDependencies } from "@get-modular/assembly"
import { many, required, type CompositionProfile } from "@get-modular/core"
import { effectFor, implement } from "@get-modular/effect"
import { Context, Effect } from "effect"
import { checkBindings, type Binding } from "./wiring.ts"

const Value = defineContract<number>()({ id: "test/value", revision: 1 })
interface Ports extends CapabilitiesOf<typeof Value> {}
const owner = { authority: "test", path: ["bindings"] }
const valueDeclaration = declareModule({
  moduleId: "test/value", implementationId: "test/value/default", owner,
  provides: [Value.provide()], slots: [],
})
const rootDeclaration = declareModule({
  moduleId: "test/root", implementationId: "test/root/default", owner,
  provides: [], slots: [Value.slot("first", required()), Value.slot("second", required())],
})
const declarations = [valueDeclaration, rootDeclaration]
const roots = ["test/root/default"]
const binding = (slot: string, provider = "test/value/default"): Binding =>
  ({ module: "test/root/default", slot, provider })

async function composition() {
  let calls = 0
  const value = implement<Ports>()(valueDeclaration, () => Effect.sync(() => {
    calls += 1
    return { instance: 1, capabilities: { "test/value": 1 } }
  }))
  const root = implement<Ports>()(rootDeclaration, () => Effect.sync(() => {
    calls += 1
    return { instance: undefined, capabilities: {} }
  }))
  const prepared = await effectFor<Ports>().prepare({
    profileId: "test/bindings", modules: [value, root], roots: { root },
  })
  if (prepared.status !== "prepared") assert.fail("the TEST inventory does not compose")
  assert.equal(calls, 0)
  return prepared.composition
}

const mismatch = (rule: string) => (error: unknown): boolean => {
  assert.ok(typeof error === "object" && error !== null && "code" in error && "details" in error)
  assert.equal(error.code, "conformance.wiring.mismatch")
  const details = error.details
  assert.ok(typeof details === "object" && details !== null && "differences" in details)
  const differences = details.differences
  assert.ok(Array.isArray(differences))
  assert.ok(differences.some((difference: unknown) =>
    typeof difference === "object" && difference !== null && "rule" in difference && difference.rule === rule))
  return true
}

test("equal provider pins and every promised binding agree in either order", async () => {
  const actual = await composition()
  const bindings = [binding("first"), binding("second")]
  for (const rows of [bindings, bindings.toReversed()]) {
    checkBindings(actual, declarations, { bindings: rows, roots, unused: { "test/value": "test/value/default" } })
  }
  // ADR-0037 allows an unlisted completed required row with one pinned provider.
  checkBindings(actual, declarations, { bindings: [binding("first")], roots })
})

test("a correct later binding cannot erase a wrong provider pin", async () => {
  const actual = await composition()
  const bindings = [binding("first", "test/value/wrong"), binding("second")]
  for (const rows of [bindings, bindings.toReversed()]) {
    assert.throws(() => checkBindings(actual, declarations, { bindings: rows, roots }),
      mismatch("oracle-provider-conflict"))
  }
})

test("conflicting promises for the same slot refuse in either order", async () => {
  const actual = await composition()
  const bindings = [binding("first", "test/value/wrong"), binding("first"), binding("second")]
  for (const rows of [bindings, bindings.toReversed()]) {
    assert.throws(() => checkBindings(actual, declarations, { bindings: rows, roots }),
      mismatch("oracle-row-conflict"))
  }
})

test("a binding cannot overwrite a conflicting unused capability pin", async () => {
  const actual = await composition()
  assert.throws(() => checkBindings(actual, declarations, {
    bindings: [binding("first"), binding("second")], roots,
    unused: { "test/value": "test/value/wrong" },
  }), mismatch("oracle-provider-conflict"))
})

test("every promised row is checked even when another row uses the same capability", async () => {
  const actual = await composition()
  const missing = {
    ...actual,
    plan: { ...actual.plan, bindings: actual.plan.bindings.filter((row) => row.slotId !== "first") },
  }
  assert.throws(() => checkBindings(missing, declarations, {
    bindings: [binding("first"), binding("second")], roots,
  }), mismatch("row"))
})


interface ProjectTabPort {
  readonly open: () => string
}
const TabPort = defineContract<ProjectTabPort>()({ id: "test/project-tab", revision: 1 })
const FutureTabPort = defineContract<ProjectTabPort>()({ id: "test/project-tab", revision: 2 })
const OtherPort = defineContract<boolean>()({ id: "test/unrelated-port", revision: 1 })
interface ProjectPorts extends CapabilitiesOf<typeof TabPort | typeof OtherPort> {}
interface FutureProjectPorts extends CapabilitiesOf<typeof FutureTabPort> {}
const tabConsumer = declareModule({
  moduleId: "test/projects", implementationId: "test/projects/default", owner,
  provides: [], slots: [TabPort.slot("primary", required()), TabPort.slot("tabs", many({ min: 1, max: 2 }))],
})
type ProjectDependencies = FactoryDependencies<ProjectPorts, typeof tabConsumer>
class ProjectRoots extends Context.Service<ProjectRoots, { readonly root: ProjectDependencies }>()(
  "test/ProjectRoots",
) {}

const tabBinding = (slotId: string, ...providerImplementationIds: string[]) =>
  ({ consumerImplementationId: tabConsumer.implementationId, slotId, providerImplementationIds })

function projectGraph() {
  const constructed: string[] = []
  const tabValue = (name: string) => Effect.sync(() => {
    constructed.push(name)
    return { instance: undefined, capabilities: { "test/project-tab": { open: () => name } } }
  })
  const overview = implement<ProjectPorts>()(declareModule({
    moduleId: "test/overview", implementationId: "test/overview/default", owner,
    provides: [TabPort.provide()], slots: [],
  }), () => tabValue("overview"))
  const history = implement<ProjectPorts>()(declareModule({
    moduleId: "test/history", implementationId: "test/history/default", owner,
    provides: [TabPort.provide()], slots: [],
  }), () => tabValue("history"))
  const future = implement<FutureProjectPorts>()(declareModule({
    moduleId: "test/future", implementationId: "test/future/default", owner,
    provides: [FutureTabPort.provide()], slots: [],
  }), () => tabValue("future"))
  const unrelated = implement<ProjectPorts>()(declareModule({
    moduleId: "test/unrelated", implementationId: "test/unrelated/default", owner,
    provides: [OtherPort.provide()], slots: [],
  }), () => Effect.sync(() => {
    constructed.push("unrelated")
    return { instance: undefined, capabilities: { "test/unrelated-port": true } }
  }))
  const root = implement<ProjectPorts>()(tabConsumer, (dependencies: ProjectDependencies) => Effect.sync(() => {
    constructed.push("root")
    return { instance: dependencies, capabilities: {} }
  }))
  const assembly = effectFor<ProjectPorts>()
  const prepare = (bindings: CompositionProfile["bindings"], extra?: typeof unrelated) => assembly.prepare({
    profileId: "test/project-tab-ports",
    modules: extra === undefined ? [overview, history, root] : [overview, history, root, extra],
    roots: { root }, bindings,
  })
  async function staleRevision(bindings: CompositionProfile["bindings"]): Promise<unknown> {
    // A JavaScript caller can pass an authenticated entry for the wrong revision.
    const input = { profileId: "test/project-tab-ports", modules: [overview, history, root, future],
      roots: { root }, bindings }
    return Reflect.apply(assembly.prepare, assembly, [input])
  }
  return { prepare, constructed, staleRevision, unrelated }
}

test("native preparation rejects missing, stale and duplicate tab ports before construction", async () => {
  const graph = projectGraph()
  const ordered = tabBinding("tabs", "test/history/default", "test/overview/default")
  const missing = await graph.prepare([ordered])
  assert.equal(missing.status, "failed")
  assert.equal(missing.error.code, "assembly.prepare.unresolved-binding")
  for (const [rows, code, extra] of [
    [[tabBinding("primary", "test/unrelated/default"), ordered], "binding.capability-missing", graph.unrelated],
    [[tabBinding("primary", "test/overview/default"), tabBinding("tabs", "test/history/default", "test/history/default")],
      "binding.duplicate", undefined],
  ] as const) {
    const result = await graph.prepare(rows, extra)
    assert.equal(result.status, "failed")
    assert.equal(result.error.code, "assembly.prepare.core-rejected")
    assert.ok(result.diagnostics.some((diagnostic) => diagnostic.code === code), code)
    assert.deepEqual(graph.constructed, [])
  }
  const stale = await graph.staleRevision([tabBinding("primary", "test/future/default"), ordered])
  assert.ok(typeof stale === "object" && stale !== null && "status" in stale && stale.status === "failed")
  assert.ok("error" in stale && typeof stale.error === "object" && stale.error !== null && "code" in stale.error)
  assert.equal(stale.error.code, "assembly.prepare.core-rejected")
  assert.ok("diagnostics" in stale && Array.isArray(stale.diagnostics))
  assert.ok(stale.diagnostics.some((diagnostic: unknown) =>
    typeof diagnostic === "object" && diagnostic !== null && "code" in diagnostic &&
    diagnostic.code === "binding.compatibility-mismatch"))
  assert.deepEqual(graph.constructed, [])
})

test("native many keeps the declared row and selects the exact narrow provider", async () => {
  const graph = projectGraph()
  const ordered = tabBinding("tabs", "test/history/default", "test/overview/default")
  const prepared = await graph.prepare([tabBinding("primary", "test/overview/default"), ordered])
  assert.equal(prepared.status, "prepared")
  assert.deepEqual(graph.constructed, [])
  ordered.providerImplementationIds.reverse()

  const program = Effect.gen(function* () {
    const { root } = yield* ProjectRoots
    assert.equal(root.primary.open(), "overview")
    assert.deepEqual(root.tabs.map((tab) => tab.open()), ["history", "overview"])
    assert.equal(root.tabs.at(1), root.primary)
    assert.ok(Object.isFrozen(root.tabs))
  })
  await Effect.runPromise(Effect.provide(program, prepared.prepared.layer(ProjectRoots)))
  assert.deepEqual(graph.constructed.toSorted(), ["history", "overview", "root"])
})
