import type { ReviewAccess } from "../../commands/contracts/review-access.ts"
import { Effect } from "effect"
import type { Json } from "@extension-foundation/core"
import { HostError } from "../../commands/contracts/host-error.ts"
import type { AreaCommands } from "../../commands/contracts/commands.ts"
import type { OrdinaryDraftField, ViewCommands } from "../../commands/contracts/view.ts"
import type { Subject } from "../../installations/contracts/subject.ts"
import type { Ask } from "../domain/messages.ts"
import { SourceAnswer } from "../application/ports/page.ts"
import { parsePrepared } from "../domain/messages.ts"
import type { sourceReferences } from "./sources.ts"

export interface PageContext {
  readonly ordinaryDraftFields?: readonly OrdinaryDraftField[]
  readonly area: AreaCommands & ViewCommands
  readonly reviewAccess: ReviewAccess
  readonly closeReviews: () => void
  readonly by: Subject
  readonly sources: ReturnType<typeof sourceReferences>
  readonly arrange: (place: string, value: { readonly hidden: readonly string[]; readonly order: readonly string[] }) => Effect.Effect<void, unknown>
  readonly settingsChanged: () => void
}
const plain = <A, E>(work: Effect.Effect<A, E>): Effect.Effect<Json, E> => Effect.map(work, (value): Json => {
  if (value === undefined) {return null}
  // Host results have data contracts; detach mutable producer arrays before framing.
  return JSON.parse(JSON.stringify(value)) as Json
})
function preparedCall(context: PageContext, request: Extract<Ask, { readonly command: "runPrepared" }>) {
  const prepared = parsePrepared(request.args.prepared.prepared)
  if (prepared === undefined) {return Effect.fail(new HostError("invalid-value"))}
  return Effect.flatMap(context.sources.resolve(prepared.from.reference), (item) => {
    const { from } = prepared
    if (from.plugin !== item.plugin || from.version !== item.version || from.contribution !== item.contribution) {
      return Effect.fail(new HostError("unavailable", undefined, "unavailable", "later"))
    }
    return Effect.map(context.area.callFrom(item.source, prepared.target, { input: prepared.input, open: request.args.open, ...(context.sources.instance === undefined ? {} : { instance: context.sources.instance }) }, context.by),
      (result): SourceAnswer => new SourceAnswer(from.reference, result.value, result.current))
  })
}
type InstallationAsk = Extract<Ask, { readonly command: "preview" | "install" | "update" | "previewRollback" | "rollback" | "previewRemoval" | "remove" }>
const installationCommand = (command: Ask["command"]): boolean =>
  command === "preview" || command === "install" || command === "update" || command === "previewRollback"
  || command === "rollback" || command === "previewRemoval" || command === "remove"
function isInstallation(request: Ask): request is InstallationAsk {
  return installationCommand(request.command)
}

function installationAnswer(context: PageContext, request: InstallationAsk): Effect.Effect<Json, unknown> {
  const { area, by } = context
  switch (request.command) {
    case "preview": return plain(area.preview(request.args.source, by, context.reviewAccess))
    case "install": return plain(area.install(request.args.preview, by, request.args.choice, context.reviewAccess))
    case "update": return plain(area.update(request.args.preview, by, context.reviewAccess))
    case "previewRollback": return plain(area.previewRollback(request.args.plugin, by, context.reviewAccess))
    case "rollback": return plain(area.rollback(request.args.preview, by, request.args.data, context.reviewAccess))
    case "previewRemoval": return plain(area.previewRemoval(request.args.plugin, by, context.reviewAccess))
    case "remove": return plain(area.remove(request.args.preview, by, request.args.choice, context.reviewAccess))
  }
}
export function answerPage(context: PageContext, request: Ask): Effect.Effect<Json | SourceAnswer, unknown> {
  if (isInstallation(request)) { return installationAnswer(context, request) }
  const { area, by } = context
  switch (request.command) {
    case "operation": return plain(area.operation(request.args.plugin, request.args.operation, by))
    case "history": return plain(area.history(request.args.filter, request.args.limit, by))
    case "enable": return plain(area.enable(request.args.plugin, request.args.revision, by))
    case "disable": return plain(area.disable(request.args.plugin, request.args.revision, by))
    case "inspectChoice": return plain(area.inspectChoice(request.args.target, request.args.contribution, by, context.reviewAccess))
    case "chooseReviewed": return plain(area.chooseReviewed(request.args.preview, request.args.choice, by, context.reviewAccess))
    case "choose": return plain(area.choose(request.args.target, request.args.contribution, by))
    case "order": return plain(area.order(request.args.target, request.args.contributions, by))
    case "answer": return plain(area.answer(request.args.question, request.args.answer, by, request.args.wider))
    case "allow": return plain(area.allow(request.args.plugin, request.args.grants, by))
    case "revoke": return plain(area.revoke(request.args.plugin, request.args.grants, by))
    case "trust": return plain(area.trust(request.args.plugin, request.args.on, by, request.args.everyone))
    case "saveSettings": return plain(area.saveSettingsReviewed(request.args.plugin, request.args.edit, by).pipe(Effect.tap(() => Effect.sync(context.settingsChanged))))
    case "arrange": return plain(context.arrange(request.args.place, { hidden: request.args.hidden, order: request.args.order }))
    case "runPrepared": return preparedCall(context, request)
    case "callFrom": return Effect.flatMap(context.sources.resolve(request.args.from.reference), (item) => Effect.map(
      area.callFrom(item.source, request.args.target, { input: request.args.input, open: request.args.open, ...(context.sources.instance === undefined ? {} : { instance: context.sources.instance }) }, by),
      (result): SourceAnswer => new SourceAnswer(request.args.from.reference, result.value, result.current)))
  }
}
