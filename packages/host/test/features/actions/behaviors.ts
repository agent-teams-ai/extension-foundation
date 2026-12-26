import { Effect } from "effect"
import type { Json } from "@extension-foundation/core"
import { CallFailed } from "../../../src/features/plugin-instance/contracts/errors.ts"
import type { Invocation } from "../../../src/features/plugin-instance/contracts/instance-factory.ts"
import type { Handler } from "./support.ts"

export const fail = (): Effect.Effect<never, CallFailed> =>
  Effect.fail(new CallFailed({ code: "failed", retry: "never" }))

export const answer = (value: unknown): Handler => () => Effect.succeed(value)

export const callNext = (invocation: Invocation, value: Json) =>
  Effect.tryPromise({
    try: () => invocation.next?.(value) ?? Promise.reject(new Error("no next")),
    catch: () => new CallFailed({ code: "failed", retry: "never" }),
  })

export const titled = (input: unknown): string =>
  typeof input === "object" && input !== null && "title" in input ? String(input.title) : ""

/** A wrapper that prefixes the title and returns what `next` returned with a mark. */
export const prefixing =
  (prefix: string): Handler =>
  (invocation) =>
    Effect.map(callNext(invocation, { title: `${prefix}${titled(invocation.input)}` }), (result) => ({
      title: `${titled(result)}<${prefix}`,
    }))
