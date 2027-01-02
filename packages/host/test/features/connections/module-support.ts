import type { AssetDelivery } from "../../../src/features/connections/index.ts"
import { declareModule } from "@get-modular/assembly"
import { effectFor, implement } from "@get-modular/effect"
import type { FactoryDependencies } from "@get-modular/assembly"
import { Context, Effect } from "effect"
import type { AreaCommands } from "../../../src/features/commands/contracts/commands.ts"
import type { AuthorizedItem, ViewCommands } from "../../../src/features/commands/contracts/view.ts"
import type { Connections } from "../../../src/features/connections/contracts/connections.ts"
import { CommandsContract, GrantsContract, PlaceChoicesContract, QuestionsContract } from "../../../src/features/connections/composition/connections.contracts.ts"
import type { ConnectionsPorts } from "../../../src/features/connections/composition/connections.contracts.ts"
import { connectionsDeclaration } from "../../../src/features/connections/composition/connections.declaration.ts"
import { connectionsGroup } from "../../../src/features/connections/composition/connections.group.ts"
import { connectionsModule } from "../../../src/features/connections/composition/connections.module.ts"

export type Neighbours = FactoryDependencies<ConnectionsPorts, typeof connectionsDeclaration>
const unexpected = () => Effect.die("unexpected neighbour call")
export const described: AuthorizedItem = {
  source: { revocation: 0, area: "work", installationId: "installation", generationId: "generation", executionId: "execution", plugin: "a/plugin", contribution: "a/plugin/page" },
  id: "a/plugin/page", contribution: "a/plugin/page", plugin: "a/plugin", version: "1.0.0", digest: "digest", pluginTitle: "Plugin",
  fields: { title: "Page" }, uses: ["a/plugin/run"], views: [],
}
export function neighbours() {
  let subscriptions = 0
  const calls: string[] = []
  const changes = (_listener: () => void) => Effect.acquireRelease(
    Effect.sync(() => { subscriptions += 1 }), () => Effect.sync(() => { subscriptions -= 1 }),
  )
  const area: AreaCommands & ViewCommands = {
    closeReviews: () => {}, operation: unexpected, preview: unexpected, previewRemoval: unexpected, previewRollback: unexpected, rollback: unexpected, install: unexpected, update: unexpected, enable: unexpected, disable: unexpected, remove: unexpected,
    inspectChoice: unexpected, chooseReviewed: unexpected, choose: unexpected, order: unexpected, items: () => [], call: unexpected, emit: unexpected, relations: unexpected,
    diagnostics: unexpected, answer: unexpected, allow: unexpected, revoke: unexpected, trust: unexpected,
    settings: unexpected, saveSettings: unexpected, history: unexpected, objectRemoved: unexpected, objectRenamed: unexpected,
    list: () => Effect.succeed([]),
    newerVersions: unexpected,
    questions: (by) => Effect.succeed({ items: [], limited: [by.id] }),
    permissions: (_plugin, by) => Effect.succeed({ items: [], grants: [], trusted: [by.id] }),
    readSettings: (_plugin, owner, by) => Effect.succeed({ fields: [], values: { mine: by.id }, origins: {}, expected: owner === "everyone"
      ? { owner, installationId: "installation", installationRevision: 1, revision: "absent" }
      : { owner, installationId: "installation", installationRevision: 1, revision: "absent", sharedRevision: "absent" } }),
    saveSettingsReviewed: () => Effect.void,
    changes,
    viewItems: () => Effect.succeed([described]),
    assetFile: unexpected,
    callFrom: (_source, _target, request, by) => Effect.sync(() => { calls.push(by.id); return { value: request.input, current: () => true } }),
    openView: unexpected, nestedItems: unexpected,
    watchState: (_source, _wanted, by, observer) => Effect.andThen(changes(() => {}), Effect.sync(() => observer.value(by.id))),
  }
  const dependencies: Neighbours = {
    commands: { area: () => Effect.succeed(area), close: Effect.succeed({ complete: true, settled: true, debts: [] }), closed: () => false },
    questions: { ask: unexpected, list: unexpected, answer: unexpected, removeAll: unexpected, moveObject: unexpected, changes: (_area, listener) => changes(listener) },
    grants: { recoverClaims: unexpected, retireClaim: unexpected, retireRoot: unexpected, recoverRoots: unexpected, revocation: () => 0, authority: () => Object.assign(() => true, { use: () => Effect.succeed(true) }), of: unexpected, add: unexpected, use: unexpected, revoke: unexpected, trust: unexpected, removeAll: unexpected, moveObject: unexpected, changes: (_area, listener) => changes(listener) },
    "place-choices": { read: unexpected, save: unexpected, changes: (_area, listener) => changes(listener) },
  }
  return { dependencies, area, calls, subscriptions: () => subscriptions }
}
const neighbourDeclaration = declareModule({
  moduleId: "extension-foundation/host/connections-test-neighbours",
  implementationId: "extension-foundation/host/connections-test-neighbours/memory",
  owner: { authority: "extension-foundation", path: ["host"] },
  provides: [CommandsContract.provide(), GrantsContract.provide(), PlaceChoicesContract.provide(), QuestionsContract.provide()], slots: [],
})
export class Roots extends Context.Service<Roots, { readonly feature: Connections<AssetDelivery> }>()("connections-test/Roots") {}
export const prepareFeature = (dependencies: Effect.Effect<Neighbours, Error>) => {
  const fake = implement<ConnectionsPorts>()(neighbourDeclaration, () => Effect.map(dependencies, (value) => ({
    instance: value, capabilities: {
      "extension-foundation/host/commands": value.commands,
      "extension-foundation/host/grants": value.grants,
      "extension-foundation/host/place-choices": value["place-choices"],
      "extension-foundation/host/questions": value.questions,
    },
  })))
  return effectFor<ConnectionsPorts>().prepare({ profileId: "extension-foundation/host/connections/test", modules: [fake, connectionsGroup], roots: { feature: connectionsModule } })
}
