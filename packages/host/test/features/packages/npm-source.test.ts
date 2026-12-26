import assert from "node:assert/strict"
import { createHash } from "node:crypto"
import { createServer } from "node:http"
import type { IncomingMessage, ServerResponse } from "node:http"
import test from "node:test"
import type { TestContext } from "node:test"
import { Cause, Effect, Exit, Fiber } from "effect"
import { TestClock } from "effect/testing"
import { createNpmSource } from "../../../src/features/packages/adapters/npm-source.ts"
import type { PackageSource } from "../../../src/features/packages/contracts/source.ts"
import { outcome, packageBytes, withPackages } from "./support.ts"

type Handler = (request: IncomingMessage, response: ServerResponse) => void

const listen = async (t: TestContext, handler: Handler): Promise<string> => {
  const server = createServer(handler)
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve))
  t.after(() => {
    server.closeAllConnections()
    server.close()
  })
  const address = server.address()
  assert.ok(typeof address === "object" && address !== null)
  return `http://127.0.0.1:${address.port}`
}

const archive = packageBytes()
const integrity = `sha512-${createHash("sha512").update(archive).digest("base64")}`

interface Registry {
  readonly tarball?: (origin: string) => string
  readonly integrity?: string
  readonly seen?: string[]
  readonly headers?: IncomingMessage["headers"][]
}

const registry = async (t: TestContext, options: Registry = {}): Promise<PackageSource> => {
  let origin = ""
  origin = await listen(t, (request, response) => {
    options.seen?.push(request.url ?? "")
    options.headers?.push(request.headers)
    if (["/@acme/projects/1.0.0", "/@acme/projects/1.2.0", "/@acme/other/1.0.0"].includes(request.url ?? "")) {
      const tarball = options.tarball?.(origin) ?? `${origin}/files/plugin.tgz`
      response.end(JSON.stringify({ dist: { tarball, integrity: options.integrity ?? integrity } }))
    } else if (request.url === "/files/plugin.tgz") {
      response.end(archive)
    } else {
      response.statusCode = 404
      response.end()
    }
  })
  return createNpmSource({ registry: origin })
}

// The built-in npm source cannot be replaced, so the stub registry is added under another name.
const stubbed = (source: PackageSource): PackageSource => ({ ...source, name: "stub" })
const reference = "stub:@acme/projects@1.0.0"

test("an exact version is downloaded and verified, without credentials", async (t) => {
  const seen: string[] = []
  const headers: IncomingMessage["headers"][] = []
  const source = stubbed(await registry(t, { seen, headers }))
  assert.equal(await outcome(reference, [source]), "opened")
  assert.deepEqual(seen, ["/@acme/projects/1.0.0", "/files/plugin.tgz"])
  assert.equal(headers[0]?.accept, "application/json")
  assert.equal(headers.some((entry) => entry.authorization !== undefined || entry.cookie !== undefined), false)
})

test("a range, a tag or no version is version-required", async (t) => {
  const source = stubbed(await registry(t))
  for (const version of ["@^1.0.0", "@latest", "@1.x", "", "@1.0"]) {
    assert.equal(await outcome(`stub:@acme/projects${version}`, [source]), "version-required", version)
  }
})

test("a missing package, a bad name, a wrong integrity and a foreign origin are refused", async (t) => {
  const source = stubbed(await registry(t))
  assert.equal(await outcome("stub:@acme/absent@1.0.0", [source]), "not-found")
  assert.equal(await outcome("stub:../../etc@1.0.0", [source]), "not-found")
  const wrong = stubbed(await registry(t, { integrity: `sha512-${createHash("sha512").update("x").digest("base64")}` }))
  assert.equal(await outcome(reference, [wrong]), "digest-mismatch")
  const none = stubbed(await registry(t, { integrity: "" }))
  assert.equal(await outcome(reference, [none]), "digest-mismatch")
  const other = stubbed(await registry(t, { tarball: () => "http://example.invalid/plugin.tgz" }))
  assert.equal(await outcome(reference, [other]), "unknown-source")
})

test("a package of another name or version than the requested one is refused", async (t) => {
  const source = stubbed(await registry(t))
  assert.equal(await outcome("stub:@acme/other@1.0.0", [source]), "name-mismatch")
  assert.equal(await outcome("stub:@acme/projects@1.2.0", [source]), "version-mismatch")
})

test("a redirect to another origin is refused and one to the same origin is followed", async (t) => {
  let origin = ""
  origin = await listen(t, (request, response) => {
    if (request.url === "/@acme/away/1.0.0") {
      response.writeHead(302, { location: "http://example.invalid/away" })
    } else if (request.url === "/@acme/loop/1.0.0") {
      response.writeHead(302, { location: request.url })
    } else {
      response.writeHead(302, { location: `${origin}/@acme/away/1.0.0` })
    }
    response.end()
  })
  const source = stubbed(createNpmSource({ registry: origin }))
  assert.equal(await outcome("stub:@acme/away@1.0.0", [source]), "unknown-source")
  assert.equal(await outcome("stub:@acme/projects@1.0.0", [source]), "unknown-source")
  assert.equal(await outcome("stub:@acme/loop@1.0.0", [source]), "offline")
})

test("a broken connection is offline", async (t) => {
  const origin = await listen(t, (request) => request.socket.destroy())
  assert.equal(await outcome(reference, [stubbed(createNpmSource({ registry: origin }))]), "offline")
})

const waiting = (aborted: AbortSignal[]): PackageSource => ({
  name: "slow",
  read: (_reference, signal) => {
    aborted.push(signal)
    return new Promise(() => undefined)
  },
})

test("an abort interrupts the open and aborts the download", async () => {
  const seen: AbortSignal[] = []
  const controller = new AbortController()
  const exit = await withPackages((packages) => Effect.gen(function*() {
    const fiber = yield* Effect.forkChild(Effect.exit(packages.open("slow:x", controller.signal)))
    yield* Effect.yieldNow
    controller.abort()
    return yield* Fiber.join(fiber)
  }), [waiting(seen)])
  assert.ok(Exit.isFailure(exit) && Cause.hasInterrupts(exit.cause))
  assert.equal(seen[0]?.aborted, true)
})

test("a download of more than 60 seconds is offline", async () => {
  const seen: AbortSignal[] = []
  const code = await withPackages((packages) => Effect.gen(function*() {
    const fiber = yield* Effect.forkChild(Effect.flip(packages.open("slow:x", new AbortController().signal)))
    yield* TestClock.adjust("60 seconds")
    return (yield* Fiber.join(fiber)).code
  }).pipe(Effect.provide(TestClock.layer())), [waiting(seen)])
  assert.equal(code, "offline")
  assert.equal(seen[0]?.aborted, true)
})
