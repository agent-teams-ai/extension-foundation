import { Effect } from "effect"
import type { AreaState } from "../records/area-state.ts"
import type { Files, Subject } from "../ports/records.ts"
import { note, requireManage } from "../records/guard.ts"
import type { Guarding } from "../records/guard.ts"
import { arriving } from "../records/needs.ts"
import { openSource } from "../records/open-source.ts"
import type { Permissions } from "../ports/permissions.ts"
import type { Sources } from "./preview-package.ts"
import { settle } from "./settle.ts"
import type { Settling } from "./settle.ts"

export interface Installing<Ports, Relations, Entry> extends Settling<Ports, Relations, Entry>, Guarding {
  readonly sources: Sources
  readonly files: Files
  readonly permissions: Permissions
}
export interface Approved {
  readonly source: string
  readonly digest: string
}

/** The package is opened again: what is installed is exactly what was previewed. */
export function install<Ports, Relations, Entry>(
  installing: Installing<Ports, Relations, Entry>,
  state: AreaState,
  request: { readonly preview: Approved; readonly by: Subject },
) {
  return Effect.gen(function* () {
    const { preview, by } = request
    const { failures, files, installations, sources, neighbours } = installing
    const { questions, grants, settings } = installing.permissions
    yield* requireManage(installing, state.area, by)
    const opened = yield* openSource(sources.packages, preview.source)
    const { digest, manifest } = opened
    if (digest !== preview.digest) {
      return yield* Effect.fail(failures.revision(manifest.id))
    }
    const key = { area: state.area, plugin: manifest.id }
    if ((yield* installations.get(key)) !== undefined) {
      return yield* Effect.fail(failures.refused("updates-not-supported"))
    }
    // Checked again: what the preview saw may have changed.
    const { problems } = arriving(neighbours.names, state, manifest)
    if (problems.length > 0) {
      const detail = { problems: problems.map(({ code, at, need }) => ({ code, at, need })) }
      return yield* Effect.fail(failures.refused("need-problems", detail))
    }
    yield* note(installing, { area: state.area, plugin: manifest.id, by, what: "install", objects: [] })
    // A new plugin never inherits what was left of an old one with its name. Questions first: an answer in
    // between must not give a grant that stays.
    yield* questions.removeAll(key)
    yield* grants.removeAll(key)
    yield* settings.removeAll(key, "secrets")
    yield* Effect.tryPromise({ try: () => files.put(digest, opened.files), catch: failures.storage })
    const value = { key, version: manifest.version, digest, source: preview.source, enabled: true, runsAs: by }
    yield* installations.create(value, manifest)
    return yield* settle(installing, state)
  })
}
