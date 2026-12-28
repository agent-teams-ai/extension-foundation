import type { Manifest } from "@extension-foundation/core"
import { Effect } from "effect"
import type { Installation, Installations } from "../ports/records.ts"

export interface Listing {
  readonly items: readonly Installation[]
  readonly manifests: ReadonlyMap<string, Manifest>
  /** Records, or their manifests, that cannot be read. */
  readonly broken: ReadonlySet<string>
}

export function readArea(installations: Installations, area: string) {
  return Effect.gen(function* () {
    const { items, broken } = yield* installations.list(area)
    const unreadable = new Set(broken)
    const manifests = new Map<string, Manifest>()
    const loaded = new Map<string, Manifest | null>()
    for (const item of items) {
      let found = loaded.get(item.digest)
      if (found === undefined) {
        found = yield* installations.manifest(area, item.digest).pipe(
          Effect.catchTag("NotFound", () => Effect.succeed(null)),
        )
        loaded.set(item.digest, found)
      }
      if (found === null) {
        unreadable.add(item.key.plugin)
      } else {
        manifests.set(item.key.plugin, found)
      }
    }
    return { items, manifests, broken: unreadable } satisfies Listing
  })
}
