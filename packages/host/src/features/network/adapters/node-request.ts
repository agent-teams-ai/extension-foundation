import { lookup } from "node:dns/promises"
import { Agent as PlainAgent, request as plainRequest } from "node:http"
import type { ClientRequest, IncomingMessage, RequestOptions } from "node:http"
import { Agent, request } from "node:https"
import { isIP } from "node:net"
import type { LookupFunction, Socket } from "node:net"
import { MAXIMUM_BYTES } from "../application/ports/request.ts"
import type { Incoming, Outgoing, Send } from "../application/ports/request.ts"
import { blockedAddress } from "../domain/blocked-addresses.ts"
import { MAXIMUM_HEADER_BYTES } from "../domain/headers.ts"

export type Resolve = (hostname: string) => Promise<readonly { readonly address: string; readonly family: number }[]>

export const systemResolve: Resolve = (hostname) => lookup(hostname, { all: true, order: "verbatim" })

export interface TransportParts {
  readonly resolve: Resolve
  readonly isBlocked?: (address: string) => boolean
}

interface Guard {
  readonly allows: (address: string) => boolean
  readonly refuse: () => void
}

async function checkedAddresses(resolve: Resolve, guard: Guard, hostname: string) {
  const found = await resolve(hostname)
  if (found.length === 0) {
    throw new Error("no address")
  }
  if (!found.every(({ address }) => guard.allows(address))) {
    guard.refuse()
    throw new Error("blocked address")
  }
  return found.map(({ address, family }) => ({ address, family }))
}

async function answerLookup(
  checked: ReturnType<typeof checkedAddresses>,
  all: boolean,
  callback: Parameters<LookupFunction>[2],
): Promise<void> {
  const answer = await checked.then(
    (found) => ({ found }),
    (error: unknown) => ({ error: error instanceof Error ? error : new Error("lookup failed") }),
  )
  if ("error" in answer) {
    callback(answer.error, "", 0)
  } else if (all) {
    callback(null, answer.found)
  } else {
    const [first] = answer.found
    callback(null, first?.address ?? "", first?.family)
  }
}

/** The only resolution of the name: the socket connects to exactly the addresses that were checked. */
const checkedLookup = (resolve: Resolve, guard: Guard): LookupFunction => (hostname, options, callback) => {
  void answerLookup(checkedAddresses(resolve, guard, hostname), options.all === true, callback)
}

// Nothing of the request is written before the connected address is checked once more.
function sendWhenChecked(sent: ClientRequest, secure: boolean, guard: Guard, body: Uint8Array | undefined): void {
  sent.on("socket", (socket: Socket) => {
    socket.once(secure ? "secureConnect" : "connect", () => {
      if (guard.allows(socket.remoteAddress ?? "")) {
        sent.end(body)
      } else {
        guard.refuse()
        sent.destroy()
      }
    })
  })
}

function collect(response: IncomingMessage, settle: (incoming: Incoming) => void): void {
  // One buffer of its own: kept chunks would hold the larger blocks they are slices of.
  let buffer = Buffer.alloc(0)
  let size = 0
  response.on("data", (chunk: Buffer) => {
    const end = size + chunk.byteLength
    if (end > MAXIMUM_BYTES) {
      settle({ ok: false, reason: "too-large" })
      return
    }
    if (end > buffer.byteLength) {
      const grown = Buffer.alloc(Math.min(MAXIMUM_BYTES, Math.max(end, buffer.byteLength * 2)))
      buffer.copy(grown, 0, 0, size)
      buffer = grown
    }
    chunk.copy(buffer, size)
    size = end
  })
  response.on("error", () => {
    settle({ ok: false, reason: "network" })
  })
  response.on("close", () => {
    const { statusCode: status = 0, headersDistinct } = response
    const headers = Object.fromEntries(Object.entries(headersDistinct).map(([name, values]) => [name, values ?? []]))
    settle(response.complete
      ? { ok: true, status, headers, body: buffer.subarray(0, size) }
      : { ok: false, reason: "network" })
  })
}

function exchange(parts: TransportParts, outgoing: Outgoing, host: string): Promise<Incoming> {
  const { url, method, headers, body, exempt, signal } = outgoing
  const isBlocked = parts.isBlocked ?? blockedAddress
  const secure = url.protocol === "https:"
  return new Promise((resolve) => {
    let blocked = false
    const guard: Guard = { allows: (address) => exempt || !isBlocked(address), refuse: () => { blocked = true } }
    // An agent of its own for one request: no connection is used again, and no proxy of the environment is read.
    const agent = secure ? new Agent({ keepAlive: false, maxCachedSessions: 0 }) : new PlainAgent({ keepAlive: false })
    const options: RequestOptions & { readonly rejectUnauthorized: boolean } = {
      protocol: url.protocol, hostname: host, port: url.port, path: `${url.pathname}${url.search}`, method, agent,
      headers: { ...headers, ...(body === undefined ? {} : { "content-length": String(body.byteLength) }) },
      lookup: checkedLookup(parts.resolve, guard), maxHeaderSize: MAXIMUM_HEADER_BYTES, insecureHTTPParser: false,
      rejectUnauthorized: true,
    }
    const sent = (secure ? request : plainRequest)(options)
    const stop = (): void => {
      settle({ ok: false, reason: "network" })
    }
    const settle = (incoming: Incoming): void => {
      signal.removeEventListener("abort", stop)
      resolve(incoming)
      sent.destroy()
      agent.destroy()
    }
    signal.addEventListener("abort", stop, { once: true })
    sent.on("response", (response) => {
      collect(response, settle)
    })
    sent.on("upgrade", (_response, socket) => {
      socket.destroy()
      stop()
    })
    sent.on("error", (error: NodeJS.ErrnoException) => {
      const reason = error.code === "HPE_HEADER_OVERFLOW" ? "too-large" : "network"
      settle({ ok: false, reason: blocked ? "address" : reason })
    })
    sent.on("close", () => {
      settle({ ok: false, reason: blocked ? "address" : "network" })
    })
    sendWhenChecked(sent, secure, guard, body)
  })
}

export const nodeTransport = (parts: TransportParts): Send => async (outgoing) => {
  const host = outgoing.url.hostname.replace(/^\[(.*)\]$/u, "$1")
  // A literal address is not resolved, so it is checked here.
  if (!outgoing.exempt && isIP(host) !== 0 && (parts.isBlocked ?? blockedAddress)(host)) {
    return { ok: false, reason: "address" }
  }
  if (outgoing.signal.aborted) {
    return { ok: false, reason: "network" }
  }
  try {
    return await exchange(parts, outgoing, host)
  } catch {
    // Node throws for a request it cannot write; its message may repeat a header.
    return { ok: false, reason: "network" }
  }
}
