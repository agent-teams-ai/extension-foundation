import { CallError, canonicalJson } from "@extension-foundation/core/run"
import type { Json } from "@extension-foundation/core"
import type { ObjectId, Permissions, PluginView, Questionnaire } from "../features/commands/contracts/host.ts"
import type { Topic } from "../features/connections/contracts/messages.ts"
import { pageCommands } from "./commands.ts"
import { ClientConnection } from "./connection.ts"
import type { PluginClient, SettingsPart, ViewItem } from "./contracts.ts"
import type { ClientOptions, ClientTimer } from "./options.ts"
import type { Projections } from "./projection.ts"
import { Topics } from "./topics.ts"
import { viewAttachments } from "./views.ts"

/** Passive until the composition module acquires start; there is one page projection. */
export function createSession(options: ClientOptions & { readonly timer: ClientTimer; readonly projections: Projections }) {
  const status = options.projections.create<"connecting" | "open" | "refused-format" | "closed">("status", "connecting")
  const listings = new Map<string, readonly ViewItem[]>()
  let open: readonly ObjectId[] = [], ended = false
  const matching = (item: ViewItem): ViewItem | undefined => ended ? undefined : [...listings.values()].flat().find(value =>
    value.from.reference === item.from.reference && value.plugin === item.plugin && value.version === item.version
    && value.contribution === item.contribution && value.digest === item.digest
    && canonicalJson(value.uses) === canonicalJson(item.uses) && canonicalJson(value.settings ?? {}) === canonicalJson(item.settings ?? {}))
  const current = (item: ViewItem): boolean => matching(item) !== undefined
  const connection = new ClientConnection({ transport: options.transport, timer: options.timer, events: {
    ready: () => { topics.ready() },
    lost: () => { listings.clear(); attachments.disconnect(); topics.clear() },
    status: status.set,
    cleanup: cause => options.reportError?.({ subscription: "client/transport-close", cause }),
  } })
  const changed = (topic: Topic, value: Json | undefined): void => {
    if (topic.part !== "place" && topic.part !== "commands") {return}
    const name = canonicalJson(topic)
    if (value === undefined) {listings.delete(name)}
    else if (viewItems(value)) {listings.set(name, value)}
    else {listings.delete(name)}
    attachments.invalidate(new Set([...listings.values()].flatMap(items => items.map(item => item.from.reference))))
  }
  const topics = new Topics({ connection, timer: options.timer, projections: options.projections, changed })
  const attachments = viewAttachments({ connection, topics, current, open: () => open })
  const commands = pageCommands(connection)
  const close = (): void => {
    if (ended) {return}
    ended = true; attachments.invalidate(); topics.close(); connection.close()
  }
  const client: PluginClient = Object.freeze({
    status: status.live,
    plugins: topics.get<readonly PluginView[]>({ part: "plugins" }).live,
    questions: topics.get<Questionnaire>({ part: "questions" }).live,
    commands: topics.get<readonly ViewItem[]>({ part: "commands" }).live,
    permissions: plugin => topics.get<Permissions>({ part: "permissions", plugin }).live,
    settings: (plugin, owner) => topics.get<SettingsPart>({ part: "settings", plugin, owner }).live,
    place: place => topics.get<readonly ViewItem[]>({ part: "place", place }).live,
    do: commands,
    run: (item, input) => {
      const target = matching(item)?.fields.run
      if (typeof target !== "string" || item.fields.run !== target || !item.uses.includes(target)) {return Promise.reject(new CallError("unavailable", "never"))}
      return commands.callFrom({ from: item.from, target, input, open })
    },
    runPrepared: prepared => commands.runPrepared({ prepared, open }),
    setOpen: objects => { open = JSON.parse(JSON.stringify(objects)) as readonly ObjectId[] },
    view: attachments.view, close,
  } satisfies PluginClient)
  return { client, start: () => { if (!ended) {connection.start()} }, close, release: connection.release }
}

type JsonObject = { readonly [name: string]: Json }
const object = (value: Json | undefined): value is JsonObject => typeof value === "object" && value !== null && !Array.isArray(value)
const array = (value: Json | undefined): value is readonly Json[] => Array.isArray(value)
const strings = (value: Json | undefined): value is readonly string[] => array(value) && value.every(id => typeof id === "string")

function itemIdentity(item: JsonObject): boolean {
  return typeof item.id === "string" && typeof item.plugin === "string" && typeof item.contribution === "string"
    && typeof item.version === "string" && typeof item.digest === "string" && typeof item.pluginTitle === "string"
}
function manifestView(value: Json): boolean {
  return object(value) && typeof value.web === "string" && typeof value.html === "boolean"
    && (value.styles === "shared" || value.styles === "own" || value.styles === "frame")
    && (value.shared === undefined || typeof value.shared === "string")
    && (value.style === undefined || typeof value.style === "string")
    && (value.react === undefined || typeof value.react === "string")
}
function itemOptions(item: JsonObject): boolean {
  return (item.input === undefined || (object(item.input) && Object.values(item.input).every(value => typeof value === "string")))
    && (item.settings === undefined || object(item.settings))
    && (item.form === undefined || object(item.form))
    && (item.hidden === undefined || item.hidden === true)
}
function viewItem(item: Json): boolean {
  return object(item) && itemIdentity(item) && object(item.from) && typeof item.from.reference === "string"
    && object(item.fields) && strings(item.uses) && array(item.views) && item.views.every(manifestView) && itemOptions(item)
}
function viewItems(value: Json): value is Json & readonly ViewItem[] {
  return array(value) && value.every(viewItem)
}
