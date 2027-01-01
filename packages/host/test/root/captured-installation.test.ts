import assert from "node:assert/strict"
import test from "node:test"
import type { Json, NeedUse } from "@extension-foundation/core"
import { Clock, Effect } from "effect"
import { pluginPorts } from "../../src/features/commands/composition/plugin-ports.ts"
import type { GuardedStates } from "../../src/features/guarded-states/contracts/guarded-states.ts"
import { CallFailed } from "../../src/features/plugin-instance/index.ts"
import type { PluginPorts } from "../../src/features/plugin-instance/index.ts"
import type { PluginSettings } from "../../src/features/settings/index.ts"
import type { Network } from "../../src/features/network/index.ts"
import { contributionOf, facts, grant, neighbours as accessNeighbours, operation, withAccess } from "../features/access/support.ts"
import { neighbours, withCalls } from "../features/calls/support.ts"
import { prepareFeature as prepareNetwork, Roots as NetworkRoots, serve } from "../features/network/support.ts"
import { contribution, ports as unusedPorts, rawInstanceOf, testLifetime, why } from "../features/plugin-instance/support.ts"
import type { Given } from "../features/plugin-instance/support.ts"
import { ann, key, run as withSettings, secretSetting, value, world } from "../features/settings/support.ts"
import { installationOf } from "../../src/features/installations/testing/installation.ts"

const id = "acme/notes/run-handler"
type NetworkCtx = { readonly settings: { readonly token: Json }; readonly http: { readonly request: (input: Json) => Promise<Json> } }
const states: GuardedStates = { ...unusedPorts.states,
  readForeign: () => Effect.die("unused foreign state"), watchForeign: () => Effect.die("unused foreign watch"),
}

async function withNetwork<A>(settings: PluginSettings, url: string, use: (network: Network) => Promise<A>): Promise<A> {
  const prepared = await prepareNetwork(Effect.succeed(settings), [url])
  if (prepared.status !== "prepared") assert.fail(JSON.stringify(prepared))
  return Effect.runPromise(Effect.flatMap(NetworkRoots, ({ feature: { network } }) => Effect.promise(() => use(network)))
    .pipe(Effect.provide(prepared.prepared.layer(NetworkRoots))))
}
async function networkCalls<A>(settings: PluginSettings, url: string, use: (ports: PluginPorts) => Promise<A>): Promise<A> {
  return withNetwork(settings, url, (network) => withCalls({ ...neighbours({ limits: [{ to: [url] }] }), capabilities: network }, (calls) =>
    Effect.promise(() => use(pluginPorts(key.area, { calls, settings, states }, (target) => target)))))
}

const instanceFor = (installationId: string, given: Given, uses: readonly NeedUse[] = [{ id: "host/settings" }, { id: "host/http.request" }]) => rawInstanceOf({
  ...given, installation: installationOf({ key, installationId, digest: "sha256:notes", runsAs: ann }),
  contributes: [contribution({ id, target: "acme/notes/run", uses })],
  operations: [{ id: "acme/notes/run", exportName: "run", input: {}, output: {}, allow: ["handle"], uses: [] }],
})

test("Access never reads a fresh endpoint or sends HTTP for a retained old caller without secrets", { timeout: 20_000 }, async () => {
  const server = await serve(undefined, "http")
  const url = server.origin("127.0.0.1")
  const current = world([value("endpoint", { default: "https://old.example.com" })])
  const old = current.installationId
  const entered = Promise.withResolvers<void>()
  const release = Promise.withResolvers<void>()
  const reads: unknown[] = []
  const only: NeedUse = { id: "host/http.request", only: { to: [{ setting: "endpoint" }] } }
  const known = (installationId: string) => facts({ installations: [{ plugin: key.plugin, installationId }],
    targets: [operation("acme/notes/run")],
    contributions: [contributionOf(id, [only], { action: "handle", target: "acme/notes/run" })],
  })
  await withSettings(current, (settings) => Effect.promise(() => withNetwork(settings, url, async (network) => {
    const bound: PluginSettings = { ...settings, read: (captured, subject) => {
      reads.push(Reflect.get(captured, "installationId"))
      return settings.read(captured, subject)
    } }
    const dependencies = { ...accessNeighbours({ capabilities: network.list(),
      grants: [grant({ target: "host/http.request", contribution: id, limit: { to: [url] } })],
    }), settings: bound }
    await withAccess(dependencies, (access) => Effect.promise(async () => {
      await Effect.runPromise(access.refresh(key.area, known(old)))
      await withCalls({ ...neighbours(), capabilities: network, access }, (calls) => Effect.promise(async () => {
        const ports = pluginPorts(key.area, { calls, settings: bound, states }, (target) => target)
        const deadline = (await Effect.runPromise(Clock.currentTimeMillis)) + 60_000
        type Ctx = { readonly http: { readonly request: (input: Json) => Promise<Json> } }
        const instance = await instanceFor(old, { ports, run: async (_input: Json, ctx: Ctx) => {
          entered.resolve()
          await release.promise
          return ctx.http.request({ url })
        } }, [only])
        const lifetime = testLifetime()
        const running = instance.invoke(id, { lifetime }, { ...why, deadline }, new AbortController().signal)
        void running.catch(() => {})
        try {
          await entered.promise
          current.installationId = "fresh-same-digest"
          current.installationRevision += 1
          await Effect.runPromise(settings.save(key, ann, { endpoint: url }))
          await Effect.runPromise(access.refresh(key.area, known(current.installationId)))
          release.resolve()
          await assert.rejects(running, (error: unknown) => error instanceof CallFailed && error.code === "denied" && error.retry === "never")
          assert.deepEqual(reads, [old], "Access asks the captured lifetime, never the latest facts' lifetime")
          assert.equal(server.seen.length, 0)
          const fresh = await instanceFor(current.installationId, { ports,
            run: (_input: Json, ctx: Ctx) => ctx.http.request({ url }),
          }, [only])
          const freshLifetime = testLifetime()
          try { await fresh.invoke(id, { lifetime: freshLifetime }, { ...why, deadline }, new AbortController().signal) }
          finally { freshLifetime.release() }
          assert.deepEqual(reads, [old, current.installationId])
          assert.equal(server.seen.length, 1)
        } finally { release.resolve(); await running.catch(() => {}); lifetime.release() }
      }))
    }))
  })))
})

test("a retained invocation cannot load fresh settings after a same-digest reinstall", { timeout: 15_000 }, async () => {
  const current = world([value("label")])
  const old = current.installationId
  const loading = Promise.withResolvers<void>()
  const release = Promise.withResolvers<void>()
  const reads: string[] = []
  let executions = 0
  await withSettings(current, (settings) => Effect.promise(async () => {
    await Effect.runPromise(settings.save(key, ann, { label: "old" }))
    const instance = await instanceFor(old, {
      ports: { settings: (captured, subject) => { reads.push(captured.installationId); return settings.read(captured, subject) } },
      load: async () => { loading.resolve(); await release.promise; return {
        run: (_input: Json, ctx: { readonly settings: { readonly label: Json } }) => { executions += 1; return ctx.settings.label },
      } },
    })
    const lifetime = testLifetime()
    const running = instance.invoke(id, { lifetime }, why, new AbortController().signal)
    void running.catch(() => {})
    try {
      await loading.promise
      current.installationId = "fresh-same-digest"
      current.installationRevision += 1
      await Effect.runPromise(settings.save(key, ann, { label: "fresh" }))
      release.resolve()
      await assert.rejects(running, (error: unknown) => error instanceof CallFailed && error.code === "failed" && error.retry === "never")
      assert.deepEqual(reads, [old])
      assert.equal(executions, 0)
    } finally { release.resolve(); await running.catch(() => {}); lifetime.release() }
  }))
})

test("an old SDK call cannot read or send the fresh secret of a same-digest reinstall", { timeout: 20_000 }, async () => {
  const server = await serve(undefined, "http")
  const url = server.origin("127.0.0.1")
  const base = world([secretSetting("token", [url])])
  let gets = 0
  const current = { ...base, secrets: { ...base.secrets, store: { ...base.secrets.store, get: async (ref: string) => {
    gets += 1
    return base.secrets.store.get(ref)
  } } } }
  const old = current.installationId
  const entered = Promise.withResolvers<void>()
  const release = Promise.withResolvers<void>()
  const asked: unknown[] = []
  await withSettings(current, (settings) => Effect.promise(async () => {
    await Effect.runPromise(settings.save(key, ann, { token: "old-secret" }, { token: [url] }))
    const delegated: PluginSettings = { ...settings, secret: (captured, subject, name) => {
      asked.push(Reflect.get(captured, "installationId"))
      return settings.secret(captured, subject, name)
    } }
    await networkCalls(delegated, url, async (ports) => {
      const deadline = (await Effect.runPromise(Clock.currentTimeMillis)) + 60_000
      const input = (ctx: NetworkCtx): Json => ({ url, headers: { authorization: { secret: ctx.settings.token } } })
      const instance = await instanceFor(old, { ports, run: async (_input: Json, ctx: NetworkCtx) => {
        entered.resolve()
        await release.promise
        return await ctx.http.request(input(ctx))
      } })
      const lifetime = testLifetime()
      const running = instance.invoke(id, { lifetime }, { ...why, deadline }, new AbortController().signal)
      void running.catch(() => {})
      try {
        await entered.promise
        current.installationId = "fresh-same-digest"
        current.installationRevision += 1
        await Effect.runPromise(settings.save(key, ann, { token: "fresh-secret" }, { token: [url] }))
        release.resolve()
        await assert.rejects(running, (error: unknown) => {
          assert.ok(error instanceof CallFailed)
          assert.equal(error.code, "failed")
          assert.equal(error.retry, "never")
          assert.deepEqual(error.detail, { reason: "secret", name: "token" })
          return true
        })
        assert.deepEqual(asked, [old], "Factory → PluginPorts → Calls → Network keeps the captured lifetime")
        assert.deepEqual([gets, server.seen.length], [0, 0])
        const fresh = await instanceFor(current.installationId, { ports,
          run: (_input: Json, ctx: NetworkCtx) => ctx.http.request(input(ctx)),
        })
        const freshLifetime = testLifetime()
        try { await fresh.invoke(id, { lifetime: freshLifetime }, { ...why, deadline }, new AbortController().signal) }
        finally { freshLifetime.release() }
        assert.deepEqual(asked, [old, current.installationId])
        assert.deepEqual([gets, server.seen.length], [1, 1])
        assert.equal(server.seen[0]?.headers.authorization, "fresh-secret")
      } finally { release.resolve(); await running.catch(() => {}); lifetime.release() }
    })
  }))
})
