import { Effect } from "effect"
import { draftMatches } from "../domain/draft-fields.ts"
import { draftDigest } from "../adapters/draft-digest.ts"
import type { AreaState } from "../application/records/area-state.ts"
import type { Resolved } from "../application/ports/views.ts"
import type { OrdinaryDraftField } from "../contracts/view.ts"
import type { Subject } from "../../installations/contracts/subject.ts"
import type { StateRef } from "../../installations/contracts/plugin-states.ts"
import type { Wired } from "./wiring.ts"
interface Request { readonly state: AreaState; readonly source: Resolved; readonly ref: StateRef; readonly by: Subject; readonly fields: readonly OrdinaryDraftField[] }
/** Foreign hints are withheld: that callback has no same-read target facts. */
export const stateDrafts = (wired: Wired, request: Request) => Effect.gen(function* () {
  const { state, source, ref, by, fields } = request
  if (by.kind !== "person" || !fields.some((field) => field.plugin === ref.key.plugin && field.state === ref.state) || ref.key.plugin !== source.source.plugin) {return []}
  const definition = state.active.find(({ installation }) => installation.key.plugin === ref.key.plugin)?.manifest.state.find(({ id }) => id === ref.state)
  if (definition === undefined) {return []}
  const target = yield* wired.guarded.resolve(ref)
  if (!source.runtime.current()) {return []}
  return draftMatches(draftDigest, { policy: fields, person: by.id, area: state.area,
    viewer: { plugin: source.source.plugin, installationId: source.installation.installationId, contribution: source.source.contribution, digest: source.installation.digest },
    target: { plugin: target.ref.key.plugin, ...target.ref.installation, state: target.ref.state, ...(target.object === undefined ? {} : { object: target.object }) }, schema: definition.value,
  })
}).pipe(Effect.catch(() => Effect.succeed([])))
