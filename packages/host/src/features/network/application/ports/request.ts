import type { Json } from "@extension-foundation/core"

export const MAXIMUM_BYTES = 1_048_576

export interface HttpInput {
  readonly url: string
  readonly method?: "GET" | "HEAD" | "POST" | "PUT" | "PATCH" | "DELETE"
  readonly headers?: { readonly [name: string]: string | { readonly secret: { readonly secret: true; readonly name: string }; readonly prefix?: string } }
  readonly body?: string
}
export type HttpOutput = {
  readonly status: number
  readonly headers: { readonly [name: string]: string }
  readonly body: string
}

export interface Subject { readonly kind: "person" | "agent" | "service"; readonly id: string; readonly for?: string }
export interface RequestOrigin {
  readonly area: string
  readonly subject: Subject
  readonly caller?: { readonly plugin: string; readonly version: string; readonly contribution: string }
  readonly installationId?: string
  readonly signal: AbortSignal
  readonly limits: readonly Json[]
}

/** The value of a secret of one plugin, and the origins the person agreed to. */
export type ReadSecret = (
  key: { readonly area: string; readonly plugin: string; readonly installationId: string },
  subject: Subject,
  name: string,
  signal: AbortSignal,
) => Promise<{ readonly value: string; readonly sendTo: readonly string[] } | undefined>

export interface Outgoing {
  readonly url: URL
  readonly method: string
  readonly headers: Readonly<Record<string, string>>
  readonly body?: Uint8Array
  /** The address may be a local one. */
  readonly exempt: boolean
  readonly signal: AbortSignal
}
export type Incoming =
  | { readonly ok: true; readonly status: number; readonly headers: Readonly<Record<string, readonly string[]>>; readonly body: Uint8Array }
  | { readonly ok: false; readonly reason: "address" | "too-large" | "network" }

/** One exchange without redirects, cookies, proxy or reuse of a connection. */
export type Send = (outgoing: Outgoing) => Promise<Incoming>

export interface NetworkDependencies {
  readonly allow: readonly string[]
  readonly send: Send
  readonly secret: ReadSecret
}
