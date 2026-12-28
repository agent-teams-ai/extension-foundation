import { CallError } from "@extension-foundation/core"
import { answerHeaders, carriedOn, headerBytes, MAXIMUM_HEADER_BYTES, pluginHeaders, validValue } from "../../domain/headers.ts"
import type { PluginHeaders } from "../../domain/headers.ts"
import { destinationOf, parsed } from "../../domain/origins.ts"
import type { Destination } from "../../domain/origins.ts"
import { MAXIMUM_BYTES } from "../ports/request.ts"
import type { HttpInput, HttpOutput, Incoming, NetworkDependencies, RequestOrigin } from "../ports/request.ts"

const MAXIMUM_REDIRECTS = 5

type Reason = "address" | "redirect" | "secret" | "header" | "too-large" | "not-text" | "network"
type Answer = Extract<Incoming, { ok: true }>

// Nothing else may go into the error: no address, header or text of the system.
const failed = (reason: Reason, extra: { readonly name?: string; readonly retry?: "later" } = {}): CallError =>
  new CallError("failed", extra.retry ?? "never", { reason, ...(extra.name === undefined ? {} : { name: extra.name }) })
const cancelled = (): CallError => new CallError("cancelled", "later")

function stopIfCancelled(signal: AbortSignal): void {
  if (signal.aborted) {
    throw cancelled()
  }
}

interface Hop {
  readonly destination: Destination
  readonly method: string
  readonly headers: Readonly<Record<string, string>>
  readonly body?: Uint8Array
}
interface Prepared {
  readonly first: Hop
  /** Every secret of the request may be sent only to these. */
  readonly sendTo: readonly (readonly string[])[]
}

async function withSecrets(
  dependencies: NetworkDependencies,
  origin: RequestOrigin,
  given: PluginHeaders,
  url: URL,
) {
  const headers = new Map(Object.entries(given.plain))
  const sendTo: (readonly string[])[] = []
  for (const { header, name, prefix } of given.secrets) {
    const { area, subject, caller, signal, installationId } = origin
    if (caller === undefined || typeof installationId !== "string" || installationId.length === 0) {
      throw failed("secret", { name })
    }
    const secret = await dependencies.secret({ area, plugin: caller.plugin, installationId }, subject, name, signal)
      .catch(() => { throw signal.aborted ? cancelled() : failed("secret", { name, retry: "later" }) })
    const value = secret === undefined ? "" : `${prefix}${secret.value}`
    if (secret === undefined || !secret.sendTo.includes(url.origin) || !validValue(value)) {
      throw failed("secret", { name })
    }
    headers.set(header, value)
    sendTo.push(secret.sendTo)
  }
  return { headers: Object.fromEntries(headers), sendTo }
}

async function prepare(dependencies: NetworkDependencies, input: HttpInput, origin: RequestOrigin): Promise<Prepared> {
  const url = parsed(input.url)
  const destination = url && destinationOf(url, origin.limits, dependencies.allow)
  if (destination === undefined) {
    throw failed("address")
  }
  const given = pluginHeaders(input.headers ?? {})
  if (given === undefined) {
    throw failed("header")
  }
  const body = input.body === undefined ? undefined : new TextEncoder().encode(input.body)
  if (body !== undefined && body.byteLength > MAXIMUM_BYTES) {
    throw failed("too-large")
  }
  const { headers, sendTo } = await withSecrets(dependencies, origin, given, destination.url)
  if (headerBytes(headers) > MAXIMUM_HEADER_BYTES) {
    throw failed("too-large")
  }
  return { first: { destination, method: input.method ?? "GET", headers, ...(body === undefined ? {} : { body }) }, sendTo }
}

const redirected = ({ status, headers }: Answer): string | undefined => {
  const { location: [first] = [] } = headers
  return [301, 302, 303, 307, 308].includes(status) ? first : undefined
}

/** The hop after a redirect. `left`: an earlier hop or this one went to another origin than the first. */
function following(
  prepared: Prepared,
  hop: Hop,
  to: { readonly status: number; readonly destination: Destination; readonly left: boolean },
): Hop {
  const { status, destination, left } = to
  const toGet = (status === 303 && hop.method !== "HEAD") || ((status === 301 || status === 302) && hop.method === "POST")
  const kept = left ? carriedOn(hop.headers) : hop.headers
  const headers = toGet ? Object.fromEntries(Object.entries(kept).filter(([name]) => name !== "content-type")) : kept
  const body = toGet ? undefined : hop.body
  return { destination, method: toGet ? "GET" : hop.method, headers, ...(body === undefined ? {} : { body }) }
}

function output(answer: Answer): HttpOutput {
  const { "content-encoding": encodings } = answer.headers
  const encoding = encodings?.join(", ").toLowerCase()
  if (encoding !== undefined && encoding !== "identity") {
    throw failed("not-text")
  }
  let body: string
  try {
    body = new TextDecoder("utf-8", { fatal: true }).decode(answer.body)
  } catch {
    throw failed("not-text")
  }
  return { status: answer.status, headers: answerHeaders(answer.headers), body }
}

/** Sends the request of a plugin and follows its redirects; every hop passes the same checks. */
export async function runRequest(
  dependencies: NetworkDependencies,
  input: HttpInput,
  origin: RequestOrigin,
): Promise<HttpOutput> {
  const { signal, limits } = origin
  stopIfCancelled(signal)
  const prepared = await prepare(dependencies, input, origin)
  stopIfCancelled(signal)
  let hop = prepared.first
  let left = false
  for (let redirects = 0; ; redirects += 1) {
    const { destination: { url, exempt }, method, body } = hop
    const headers = { ...hop.headers, "accept-encoding": "identity" }
    const answer = await dependencies.send({ url, method, headers, exempt, signal, ...(body === undefined ? {} : { body }) })
    stopIfCancelled(signal)
    if (!answer.ok) {
      throw failed(answer.reason)
    }
    const location = redirected(answer)
    if (location === undefined) {
      return output(answer)
    }
    const next = redirects < MAXIMUM_REDIRECTS ? parsed(location, url) : undefined
    if (next === undefined) {
      throw failed("redirect")
    }
    const destination = destinationOf(next, limits, dependencies.allow)
    if (destination === undefined) {
      throw failed("address")
    }
    if (!prepared.sendTo.every((origins) => origins.includes(next.origin))) {
      throw failed("redirect")
    }
    left ||= next.origin !== prepared.first.destination.url.origin
    hop = following(prepared, hop, { status: answer.status, destination, left })
  }
}
