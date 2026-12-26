import { Effect } from "effect"
import type { Packages } from "../ports/records.ts"

/** Opens a package and aborts the source when the command is interrupted. */
export const openSource = (packages: Packages, source: string) =>
  Effect.suspend(() => {
    const controller = new AbortController()
    return packages.open(source, controller.signal).pipe(
      Effect.onInterrupt(() =>
        Effect.sync(() => {
          controller.abort()
        }),
      ),
    )
  })
