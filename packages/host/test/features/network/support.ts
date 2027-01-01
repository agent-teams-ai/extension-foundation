import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { createServer as createPlain } from "node:http"
import type { IncomingMessage, RequestListener, ServerResponse } from "node:http"
import { createServer } from "node:https"
import { after } from "node:test"
import { CallError } from "@extension-foundation/core"
import { declareModule } from "@get-modular/assembly"
import { required } from "@get-modular/core"
import { effectFor, group, implement } from "@get-modular/effect"
import { Context, Effect } from "effect"
import {
  NetworkAllowContract,
  NetworkContract,
  NetworkSendContract,
  PluginSettingsContract,
} from "../../../src/features/network/composition/network.contracts.ts"
import type { NetworkPorts } from "../../../src/features/network/composition/network.contracts.ts"
import { networkGroup } from "../../../src/features/network/composition/network.group.ts"
import type { Network } from "../../../src/features/network/index.ts"
import type { PluginSettings } from "../../../src/features/settings/index.ts"
import { nodeTransport } from "../../../src/features/network/adapters/node-request.ts"
import type { Resolve } from "../../../src/features/network/adapters/node-request.ts"
import type { HttpInput, HttpOutput, ReadSecret, RequestOrigin } from "../../../src/features/network/application/ports/request.ts"
import { runRequest } from "../../../src/features/network/application/use-cases/request.ts"

const pem = (name: string): string => readFileSync(new URL(`./cert/${name}.pem`, import.meta.url), "utf8")

export interface Seen {
  readonly method: string
  readonly url: string
  readonly headers: IncomingMessage["headers"]
  readonly body: string
}
export interface Server {
  readonly port: number
  readonly seen: Seen[]
  readonly origin: (host?: string) => string
}
export type Answerer = (request: Seen, response: ServerResponse) => void

const ok: Answerer = (_request, response) => void response.end("ok")

export async function serve(answer: Answerer = ok, scheme: "https" | "http" = "https"): Promise<Server> {
  const seen: Seen[] = []
  const listener: RequestListener = (request, response) => {
    const chunks: Buffer[] = []
    request.on("data", (chunk: Buffer) => chunks.push(chunk))
    request.on("end", () => {
      const entry = { method: request.method ?? "", url: request.url ?? "", headers: request.headers, body: Buffer.concat(chunks).toString() }
      seen.push(entry)
      answer(entry, response)
    })
  }
  const server = scheme === "https" ? createServer({ key: pem("key"), cert: pem("cert") }, listener) : createPlain(listener)
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve))
  after(() => {
    server.closeAllConnections()
    server.close()
  })
  const address = server.address()
  assert.ok(typeof address === "object" && address !== null)
  const { port } = address
  return { port, seen, origin: (host = "allowed.test") => `${scheme}://${host}:${port}` }
}

export const loopback: Resolve = async () => [{ address: "127.0.0.1", family: 4 }]

export interface Setup {
  /** The origins of the limit of the plugin. */
  readonly to: readonly string[]
  /** The origins the application allows to be local or plain; by default all of `to`. */
  readonly allow?: readonly string[]
  readonly resolve?: Resolve
  readonly isBlocked?: (address: string) => boolean
  readonly secret?: ReadSecret
  /** The application itself calls: there is no plugin. */
  readonly anonymous?: true
}

export const origin = (extra: Partial<RequestOrigin> = {}): RequestOrigin & { readonly activity: string } => ({
  activity: "activity",
  installationId: "test-installation",
  area: "area",
  subject: { kind: "person", id: "ann" },
  caller: { plugin: "acme/sender", version: "1.0.0", contribution: "acme/sender/send" },
  signal: new AbortController().signal,
  limits: [],
  ...extra,
})

export const client = (setup: Setup) => {
  const dependencies = {
    allow: setup.allow ?? setup.to,
    send: nodeTransport({ resolve: setup.resolve ?? loopback, ...(setup.isBlocked === undefined ? {} : { isBlocked: setup.isBlocked }) }),
    secret: setup.secret ?? (async () => undefined),
  }
  return (input: HttpInput, extra: Partial<RequestOrigin> = {}): Promise<HttpOutput> => {
    const { caller, ...rest } = origin({ limits: [{ to: setup.to }], ...extra })
    return runRequest(dependencies, input, setup.anonymous === true || caller === undefined ? rest : { ...rest, caller })
  }
}

export async function refusal(work: Promise<unknown>): Promise<CallError> {
  const error = await work.then(() => undefined, (rejected: unknown) => rejected)
  assert.ok(error instanceof CallError, `expected a refusal, got ${String(error)}`)
  return error
}

export async function refused(work: Promise<unknown>, reason: string, retry: CallError["retry"] = "never"): Promise<CallError> {
  const error = await refusal(work)
  assert.deepEqual(
    { code: error.code, retry: error.retry, reason: Reflect.get(Object(error.detail), "reason") },
    { code: "failed", retry, reason },
  )
  return error
}

const owner = { authority: "extension-foundation", path: ["host"] }
const settingsDeclaration = declareModule({
  moduleId: "extension-foundation/host/settings", implementationId: "extension-foundation/host/settings/memory",
  owner, provides: [PluginSettingsContract.provide()], slots: [],
})
const allowDeclaration = declareModule({
  moduleId: "extension-foundation/host/network-allow", implementationId: "extension-foundation/host/network-allow/memory",
  owner, provides: [NetworkAllowContract.provide()], slots: [],
})
const sendDeclaration = declareModule({
  moduleId: "extension-foundation/host/network-send", implementationId: "extension-foundation/host/network-send/memory",
  owner, provides: [NetworkSendContract.provide()], slots: [],
})
const rootDeclaration = declareModule({
  moduleId: "extension-foundation/host/test-root", implementationId: "extension-foundation/host/test-root/default",
  owner, provides: [], slots: [NetworkContract.slot("network", required())],
})

export class Roots extends Context.Service<Roots, { readonly feature: { readonly network: Network } }>()("test/network/Roots") {}

export const prepareFeature = <E>(settings: Effect.Effect<PluginSettings, E>, allow: readonly string[] = []) => {
  const settingsModule = implement<NetworkPorts>()(settingsDeclaration, () =>
    Effect.map(settings, (value) => ({ instance: value, capabilities: { "extension-foundation/host/settings": value } })))
  const allowModule = implement<NetworkPorts>()(allowDeclaration, () =>
    Effect.succeed({ instance: allow, capabilities: { "extension-foundation/host/network-allow": allow } }))
  const sendModule = implement<NetworkPorts>()(sendDeclaration, () => {
    const send = nodeTransport({ resolve: loopback })
    const exchange = Object.freeze({ send })
    return Effect.succeed({ instance: exchange, capabilities: { "extension-foundation/host/network-send": exchange } })
  })
  const root = implement<NetworkPorts>()(rootDeclaration, (dependencies) =>
    Effect.succeed({ instance: dependencies, capabilities: {} }))
  return effectFor<NetworkPorts>().prepare({
    profileId: "extension-foundation/host/network/test",
    modules: [settingsModule, sendModule, group("extension-foundation/host/test", [allowModule, networkGroup, root])],
    roots: { feature: root },
  })
}
