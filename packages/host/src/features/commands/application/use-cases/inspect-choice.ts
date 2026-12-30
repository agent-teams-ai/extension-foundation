import { Clock, Effect } from "effect"
import { refuse, requireManage } from "../records/guard.ts"
import { choiceFacts } from "./choice-facts.ts"
import type { AreaState } from "../records/area-state.ts"
import type { Subject } from "../ports/records.ts"
import type { ChoiceWiring } from "../ports/reviewed-choice.ts"
import type { ReviewAccess } from "../records/review-access.ts"

export const inspectChoice = (wired: ChoiceWiring, state: AreaState, input: { readonly target: string; readonly contribution: string | undefined; readonly by: Subject; readonly access: ReviewAccess }) =>
  Effect.gen(function* () {
    const { target, contribution, by, access } = input
    if (!access.current()) {return yield* refuse(wired, "stale-review")}
    yield* requireManage(wired, state.area, by)
    const facts = yield* choiceFacts(wired, state, target, contribution)
    const now = yield* Clock.currentTimeMillis
    if (!access.current()) {return yield* refuse(wired, "stale-review")}
    const choices = contribution === undefined ? ["restore"] as const : ["use", "restore"] as const
    const reference = state.reviews.issue({ area: state.area, plugin: facts.slots.at(0)!.plugin, by,
      ...(access.connection === undefined ? {} : { connection: access.connection }), action: "choose", choices,
      facts: { ...facts, slots: facts.slots.map(slot => ({ ...slot })) }, choiceSnapshot: facts }, now, now + 300_000)
    if ("ok" in reference) {return yield* refuse(wired, reference.code)}
    return { target: facts.target, ...(facts.contribution === undefined ? {} : { contribution: facts.contribution }),
      ...(facts.selected === undefined ? {} : { selected: facts.selected }), preview: reference.preview, expiresAt: reference.expiresAt,
      sources: facts.slots.map(slot => ({ plugin: slot.plugin, digest: slot.digest })), choices }
  })
