import { Effect } from "effect"
import type { Json } from "@extension-foundation/core"
import { HostError } from "../../commands/contracts/host-error.ts"
import type { Scope } from "effect"
import type { Page, TopicObserver } from "../application/ports/page.ts"
import type { Watched } from "../domain/messages.ts"
import type { ClaimScope } from "../contracts/claim.ts"
import { answerPage } from "./answer-page.ts"
import type { PageContext } from "./answer-page.ts"

export interface PageSignals {
  readonly questions: (listener: () => void) => Effect.Effect<void, never, Scope.Scope>
  readonly grants: (listener: () => void) => Effect.Effect<void, never, Scope.Scope>
  readonly choices: (listener: () => void) => Effect.Effect<void, never, Scope.Scope>
  readonly settings: (listener: () => void) => Effect.Effect<void, never, Scope.Scope>
}
const data = <A, E>(work: Effect.Effect<A, E>) => Effect.map(work, (value): Json => JSON.parse(JSON.stringify(value)) as Json)
function readPage(context: PageContext, topic: Watched): Effect.Effect<Json, unknown> {
  const { area, by, sources } = context
  switch (topic.part) {
    case "plugins": return data(area.list())
    case "questions": return data(area.questions(by))
    case "permissions": return data(area.permissions(topic.plugin, by))
    case "settings": return data(area.readSettings(topic.plugin, topic.owner, by))
    case "commands": return data(Effect.map(area.viewItems("host/commands", by), (items) => sources.project("host/commands", items)))
    case "place": return data(Effect.map(area.viewItems(topic.place, by), (items) => sources.project(topic.place, items)))
    case "state": return Effect.fail(new HostError("unavailable"))
  }
}
function observePage(context: PageContext, signals: PageSignals, input: { readonly topic: Watched; readonly observer: TopicObserver }) {
  const { topic, observer } = input
  if (topic.part === "state") {
    return Effect.flatMap(context.sources.resolve(topic.from.reference), (item) => context.area.watchState(item.source, {
      state: topic.state, ordinaryDraftFields: context.ordinaryDraftFields ?? [], ...(topic.key === undefined ? {} : { itemKey: topic.key }),
    }, context.by, { value: (value, drafts) => {
      const frame: Json = drafts === undefined ? { value } : { value, drafts: drafts.map(({ field, match }) => ({ field, match })) }
      observer.value(frame)
    }, refused: observer.refused }))
  }
  const commandChanges = Effect.andThen(context.area.changes(observer.changed), signals.grants(observer.changed))
  switch (topic.part) {
    case "questions": return Effect.andThen(commandChanges, signals.questions(observer.changed))
    case "permissions": return commandChanges
    case "settings": return Effect.andThen(commandChanges, signals.settings(observer.changed))
    case "commands": case "place": return Effect.andThen(commandChanges, signals.choices(observer.changed))
    case "plugins": return commandChanges
  }
}
export function pagePort(context: PageContext, signals: PageSignals, scope?: ClaimScope): Page {
  return {
    read: (topic) => readPage(context, topic),
    observe: (topic, observer) => observePage(context, signals, { topic, observer }),
    ask: (request) => answerPage(context, request),
    assetFile: (request) => Effect.flatMap(context.sources.resolve(request.from.reference),
      (item) => context.area.assetFile(item.source, request.view, request.part)),
    claimFile: (request) => Effect.gen(function* () {
      const unavailable = () => new HostError("unavailable", undefined, "unavailable", "later")
      if (scope === undefined) {return yield* Effect.fail(unavailable())}
      if (request.view !== scope.view || request.part !== scope.part) {return yield* Effect.fail(unavailable())}
      const item = yield* context.sources.resolve(request.from.reference)
      if (item.source.contribution !== scope.contribution) {return yield* Effect.fail(unavailable())}
      const file = yield* context.area.assetFile(item.source, request.view, request.part)
      if (file.packageDigest !== scope.packageDigest || !context.sources.current(request.from.reference)) {return yield* Effect.fail(unavailable())}
      return file
    }),
    sourceCurrent: context.sources.current,
    onSourceRevoked: context.sources.onRevoked,
    clear: () => { context.closeReviews(); context.sources.clear() },
  }
}
