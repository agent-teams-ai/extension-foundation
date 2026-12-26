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
    for (const item of items) {
      const found = yield* installations.manifest(area, item.digest).pipe(
        Effect.catchTag("NotFound", () => Effect.succeed(null)),
      )
      if (found === null) {
        unreadable.add(item.key.plugin)
      } else {
        manifests.set(item.key.plugin, found)
      }
    }
    return { items, manifests, broken: unreadable } satisfies Listing
  })
}
