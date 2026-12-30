import { Effect } from "effect"
import { openSource } from "../records/open-source.ts"
import type { AreaState } from "../records/area-state.ts"
import type { Item, Names, Summary } from "../ports/permissions.ts"
import type { Sources } from "../ports/preview.ts"
import { previewManifest } from "./preview-manifest.ts"

/** Opens the package and says what installing it would meet. Nothing is written. */
export function previewPackage<Entry extends Item>(
  sources: Sources,
  context: { readonly state: AreaState; readonly names: Names; readonly summary: Summary<Entry> },
  source: string,
) {
  return openSource(sources.packages, source).pipe(Effect.flatMap(opened => previewManifest(sources, context, { source, digest: opened.digest, manifest: opened.manifest })))
}
