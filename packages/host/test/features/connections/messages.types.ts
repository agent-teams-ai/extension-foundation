import type { ClientMessage, PageRequests, Topic, ViewFrom } from "../../../src/features/connections/contracts/messages.ts"

const current: ViewFrom = { reference: "opaque-attachment" }
const call: ClientMessage = { kind: "ask", id: 6, command: "callFrom", args: { from: current, target: "a/b/open", input: {}, open: [] } }
const stop: ClientMessage = { kind: "stop", id: 6 }
const settings: Topic = { part: "settings", plugin: "a/b", owner: "person" }
void [call, stop, settings]
// @ts-expect-error the page cannot supply the authenticated actor
const actor: PageRequests["callFrom"] = { from: current, target: "a/b/open", input: {}, open: [], by: { person: "other" } }
// @ts-expect-error metadata is not a source binding
const metadata: ViewFrom = { plugin: "a/b", version: "1.0.0", contribution: "page" }
// @ts-expect-error there is no generic operation dispatcher on the page
const generic: ClientMessage = { kind: "ask", id: 7, command: "call", args: {} }
// @ts-expect-error settings reads must select one owner
const mixed: Topic = { part: "settings", plugin: "a/b" }
void [actor, metadata, generic, mixed]
