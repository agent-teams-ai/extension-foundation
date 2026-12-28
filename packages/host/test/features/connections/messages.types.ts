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

// @ts-expect-error review display facts are not publication authority
const edited: PageRequests["install"] = { preview: "ref", choice: "fresh", digest: "page-digest" }
// @ts-expect-error the source must first be reviewed by the Host
const sourceInstall: PageRequests["install"] = { source: "file:plugin.tgz", choice: "fresh" }
// @ts-expect-error history cannot select another authenticated actor
const historyActor: PageRequests["history"] = { filter: {}, limit: 10, by: { kind: "person", id: "other" } }
void [edited, sourceInstall, historyActor]
