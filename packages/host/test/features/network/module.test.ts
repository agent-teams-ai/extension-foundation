import assert from "node:assert/strict"
import test from "node:test"
import { Effect } from "effect"
import type { PluginSettings } from "../../../src/features/settings/index.ts"
import { origin, prepareFeature, refused, Roots, serve } from "./support.ts"

const settings = (secret: PluginSettings["secret"]): PluginSettings => ({
  discardReuse: () => Effect.die("unused"), reuse: () => Effect.die("unused"), retire: () => Effect.die("unused"), saveAdmitted: () => Effect.die("unused"), review: () => Effect.die("unused"), saveReviewed: () => Effect.die("unused"),
  read: () => Effect.succeed({}), save: () => Effect.void, removeAll: () => Effect.void, secret,
})

test("the network module offers http.request over the settings and the allowed origins", async () => {
  const server = await serve(undefined, "http")
  const asked: string[] = []
  const prepared = await prepareFeature(Effect.succeed(settings((key, subject, name) => {
    asked.push(`${key.area} ${key.plugin} ${Reflect.get(key, "installationId")} ${subject.id} ${name}`)
    return Effect.succeed({ value: "v", sendTo: [server.origin("127.0.0.1")] })
  })), [server.origin("127.0.0.1")])
  assert.equal(prepared.status, "prepared")
  if (prepared.status !== "prepared") return
  const network = await Effect.runPromise(
    Effect.map(Roots, ({ feature }) => feature.network).pipe(Effect.provide(prepared.prepared.layer(Roots))))
  assert.deepEqual(network.list().map(({ id, effect, importance }) => [id, effect, importance]), [["host/http.request", "send", undefined]])
  const url = server.origin("127.0.0.1")
  const limits = [{ to: [url] }]
  const answer = await network.run("host/http.request", { url, headers: { "x-key": { secret: { secret: true, name: "key" } } } }, origin({ limits }))
  assert.equal(Reflect.get(Object(answer), "status"), 200)
  assert.equal(server.seen[0]?.headers["x-key"], "v")
  assert.deepEqual(asked, ["area acme/sender test-installation ann key"])
  await refused(network.run("host/http.request", { url, surprise: 1, method: "TRACE" }, origin({ limits })), "network")
  await assert.rejects(network.run("host/other", { url }, origin({ limits })), { code: "unavailable" })
})

test("a failing settings provider fails the construction", async () => {
  const failed = await prepareFeature(Effect.fail(new Error("no settings")))
  assert.equal(failed.status, "prepared")
  if (failed.status !== "prepared") return
  const outcome = await Effect.runPromiseExit(Effect.provide(Roots, failed.prepared.layer(Roots)))
  assert.equal(outcome._tag, "Failure")
})
