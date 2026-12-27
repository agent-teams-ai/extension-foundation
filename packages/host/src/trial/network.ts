import { Compile } from "typebox/compile"
import { Type } from "typebox"
import type { Static } from "typebox"
import { CallError } from "@extension-foundation/core"
import type { Send } from "../features/network/application/ports/request.ts"
import type { answerSource } from "./answers.ts"
import type { TrialJournal } from "./journal.ts"

const response = Type.Object({ status: Type.Integer(), headers: Type.Record(Type.String(), Type.String()), body: Type.String() })
const check = Compile(response)
const isResponse = (value: unknown): value is Static<typeof response> => check.Check(value)

/** There is no production transport or DNS fallback in this adapter. */
export function trialNetwork(answer: ReturnType<typeof answerSource>, seen: TrialJournal): Send {
  return async ({ url, method, body }) => {
    seen.addCapability("host/http.request", { url: url.href, method, ...(body === undefined ? {} : { body: "[omitted]" }) }, "plan")
    const { value } = answer("host/http.request")
    if (!isResponse(value)) { throw new CallError("failed", "never", { reason: "plan-output" }) }
    return { ok: true, status: value.status, headers: Object.fromEntries(Object.entries(value.headers).map(([name, text]) => [name, [text]])),
      body: new TextEncoder().encode(value.body) }
  }
}
