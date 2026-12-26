import { Effect } from "effect"
import type { AreaState } from "../records/area-state.ts"
import type { Failures } from "../ports/failures.ts"
import type { Files, Subject } from "../ports/records.ts"
import { openSource } from "../records/open-source.ts"
import type { Sources } from "./preview-package.ts"
import { settle } from "./settle.ts"
import type { Settling } from "./settle.ts"

export interface Installing<Ports, Relations, Entry> extends Settling<Ports, Relations, Entry> {
  readonly sources: Sources
  readonly files: Files
  readonly failures: Failures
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
    const { failures, files, installations, sources } = installing
    const opened = yield* openSource(sources.packages, preview.source)
    const { digest, manifest } = opened
    if (digest !== preview.digest) {
      return yield* Effect.fail(failures.revision(manifest.id))
    }
    const key = { area: state.area, plugin: manifest.id }
    if ((yield* installations.get(key)) !== undefined) {
      return yield* Effect.fail(failures.refused("updates-not-supported"))
    }
    yield* Effect.tryPromise({ try: () => files.put(digest, opened.files), catch: failures.storage })
    const value = { key, version: manifest.version, digest, source: preview.source, enabled: true, runsAs: by }
    yield* installations.create(value, manifest)
    return yield* settle(installing, state)
  })
}
