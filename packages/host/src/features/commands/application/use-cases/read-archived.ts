import { Effect } from "effect"
import type { ArchiveCleanupPorts } from "../ports/retention.ts"

/** The public command owner replaces private archive facts with fresh opaque review references. */
export const readArchived = (ports: Pick<ArchiveCleanupPorts, "authorize" | "archive">, area: string) => Effect.gen(function* () {
  yield* ports.authorize()
  const archives = yield* ports.archive.list(area)
  yield* ports.authorize()
  return archives
})
