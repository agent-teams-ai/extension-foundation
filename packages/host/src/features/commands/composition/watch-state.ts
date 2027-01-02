import { stateDrafts } from "./state-drafts.ts"
import type { DraftMatch, Json } from "@extension-foundation/core"
import { Effect, Exit, Queue, Scope } from "effect"
import type { Subject } from "../../installations/contracts/subject.ts"
import { causeOf } from "../application/records/cause.ts"
import { resolveSource } from "../application/records/view-source.ts"
import type { AreaState } from "../application/records/area-state.ts"
import type { OrdinaryDraftField, ResolvedSource } from "../contracts/view.ts"
import { CallFailed } from "../../plugin-instance/contracts/errors.ts"
import type { Wired } from "./wiring.ts"
interface Observer { readonly value: (value: Json, drafts?: readonly DraftMatch[]) => void; readonly refused: (failure: CallFailed) => void }
interface Watching { readonly from: ResolvedSource; readonly wanted: { readonly state: string; readonly itemKey?: Json; readonly ordinaryDraftFields?: readonly OrdinaryDraftField[] }; readonly by: Subject; readonly observer: Observer }
const failureOf = (failure: unknown): CallFailed => failure instanceof CallFailed ? failure : new CallFailed({ code: "failed", retry: "later" })

const notify = (run: () => void) => Effect.sync(run).pipe(Effect.catchCause((cause) => Effect.logError("view state listener failed", cause)))

const forwardForeign = (current: () => boolean, observer: Observer, state: { readonly closed: () => boolean; readonly fail: (failure: CallFailed) => void }) => ({
  value: (value: Json) => {
    if (state.closed()) {return}
    if (!current()) { state.fail(new CallFailed({ code: "unavailable", retry: "later" })); return }
    observer.value(value, [])
  },
  refused: state.fail,
})

export const watchState = (wired: Wired, state: AreaState, request: Watching) => Effect.gen(function* () {
  const parent = yield* Effect.scope
  const scope = yield* Scope.fork(parent)
  const queue = yield* Queue.sliding<void>(1)
  let closed = false
  const isClosed = () => closed
  const refusal: { value: CallFailed | undefined } = { value: void 0 }
  const changed = () => { Queue.offerUnsafe(queue, void 0) }
  yield* Effect.addFinalizer(() => Effect.sync(() => { closed = true }))
  yield* Scope.provide(state.changes.watch(state.area, changed), scope)
  const { from, wanted, by, observer } = request
  const source = yield* resolveSource(wired.viewSources, state, from).pipe(Effect.mapError(failureOf))
  const own = state.active.find((entry) => entry.installation.key.plugin === from.plugin)?.manifest.state.some(({ id }) => id === wanted.state) === true
  if (!own && !source.contribution.uses.some(({ id }) => id === wanted.state)) {return yield* Effect.fail(new CallFailed({ code: "denied", retry: "never" }))}
  const cause = yield* causeOf(wired, by, 10_000)
  const caller = { plugin: from.plugin, version: source.installation.version, contribution: from.contribution }
  const foreign = { area: state.area, caller, wanted: { state: state.rename(wanted.state), itemKey: wanted.itemKey }, cause }
  const ref = { installation: { installationId: source.installation.installationId, generationId: source.installation.generationId, data: source.installation.data }, key: source.installation.key, state: wanted.state, subject: by, ...(wanted.itemKey === undefined ? {} : { itemKey: wanted.itemKey }) }
  const subscribe = Effect.gen(function* () {
    if (own) {yield* wired.guarded.watch(ref, changed)}
    else {yield* wired.guarded.watchForeign(foreign, forwardForeign(source.runtime.current, observer, {
      closed: () => closed, fail: (failure) => { refusal.value = failure; changed() },
    }))}
  })
  yield* Scope.provide(subscribe, scope).pipe(Effect.mapError(failureOf))
  const read = own ? Effect.map(wired.guarded.read(ref), ({ value }) => value) : Effect.succeed(void 0)
  const deliver = Effect.gen(function* () {
    for (;;) {
      if (closed) {return}
      if (refusal.value !== undefined) {return yield* Effect.fail(refusal.value)}
      const current = yield* resolveSource(wired.viewSources, state, from)
      const drafts = own ? yield* stateDrafts(wired, { state, source: current, ref, by, fields: wanted.ordinaryDraftFields ?? [] }) : []
      const value = yield* read
      if (isClosed()) {return}
      if (!current.runtime.current()) {return yield* Effect.fail(new CallFailed({ code: "unavailable", retry: "later" }))}
      yield* notify(() => { if (!closed && value !== undefined) {observer.value(value, drafts)} })
      yield* Queue.take(queue)
    }
  }).pipe(Effect.catch((failure) => Effect.gen(function* () {
    if (closed) {return}
    closed = true
    yield* Scope.close(scope, Exit.void)
    yield* notify(() => { observer.refused(failureOf(failure)) })
  })))
  yield* Effect.forkIn(deliver, parent)
})
