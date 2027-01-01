import assert from "node:assert/strict"
import test from "node:test"
import { Effect } from "effect"
import { HostError } from "../../../src/features/commands/contracts/host-error.ts"
import { nestedItems } from "../../../src/features/commands/composition/view-items.ts"
import type { Wired } from "../../../src/features/commands/composition/wiring.ts"
import type { AreaState } from "../../../src/features/commands/application/records/area-state.ts"

// Hold a real source lookup within nestedItems: child retires before parent recheck returns.
test("nested inspection refuses an earlier child retired during a later parent lookup", { timeout: 10000 }, async () => {
  const entered = Promise.withResolvers<void>(), release = Promise.withResolvers<void>()
  let parentReads = 0, childLive = true
  const point = "test/parent/panel", parentPlugin = "test/parent", childPlugin = "test/child"
  const installation = (plugin: string) => ({ key: { area: "test", plugin }, enabled: true, installationId: `${plugin}-i`, generationId: `${plugin}-g`, digest: "sha256:x" })
  const parentInstallation = installation(parentPlugin), childInstallation = installation(childPlugin)
  const view = { web: "view.js", styles: "shared", html: false }
  const parentContribution = { id: `${parentPlugin}/view`, action: "add", target: "app/root/tab", fields: {}, views: [view], uses: [] }
  const childContribution = { id: `${childPlugin}/risk`, action: "add", target: point, fields: {}, views: [view], uses: [] }
  const manifest = (contributes: object[], places: object[]) => ({ title: "Fixture", version: "1.0.0", contributes, opens: { places, operations: [], events: [] }, state: [] })
  const parent = { area: "test", plugin: parentPlugin, contribution: parentContribution.id, revocation: 1, installationId: parentInstallation.installationId, generationId: parentInstallation.generationId, executionId: `${parentPlugin}-e` }
  const state = { area: "test", active: [
    { installation: parentInstallation, manifest: manifest([parentContribution], [{ id: point, kind: "panel", input: { type: "object" } }]) },
    { installation: childInstallation, manifest: manifest([childContribution], []) },
  ] } as unknown as AreaState
  const runtime = (plugin: string) => ({ executionId: `${plugin}-e`, current: () => plugin !== childPlugin || childLive })
  const wire = {
    neighbours: { actions: { items: () => [{ id: childContribution.id, plugin: childPlugin, contribution: childContribution.id, fields: {} }] }, running: { observe: ({ plugin }: { plugin: string }) => runtime(plugin) } },
    choices: { read: () => Effect.succeed({ hidden: [], order: [] }) },
    permissions: { grants: { revocation: () => 1 } }, capabilities: { list: () => [] },
    viewSources: { revocation: () => 1, contracts: () => new Map(), running: { observe: ({ plugin }: { plugin: string }) => runtime(plugin) },
      fail: (code: string) => new HostError(code), installations: { get: ({ plugin }: { plugin: string }) => Effect.promise(async () => {
        if (plugin === parentPlugin && ++parentReads === 2) { entered.resolve(); await release.promise }
        return plugin === parentPlugin ? parentInstallation : childInstallation
      }) } },
  } as unknown as Wired
  const result = Effect.runPromise(nestedItems(wire, state, parent, point, {}, { kind: "person", id: "local" }))
  try {
    await entered.promise
    childLive = false
  } finally { release.resolve() }
  await assert.rejects(result, (error: unknown) => error instanceof HostError && error.code === "unavailable")
})
