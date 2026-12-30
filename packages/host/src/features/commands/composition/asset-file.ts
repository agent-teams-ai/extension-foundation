import { Effect } from "effect"
import { resolveSource } from "../application/records/view-source.ts"
import type { AreaState } from "../application/records/area-state.ts"
import type { ResolvedSource } from "../contracts/view.ts"
import type { Wired } from "./wiring.ts"

/** Resolve only the selected contribution's declared web or style asset. */
export const assetFile = (wired: Wired, state: AreaState, input: { readonly source: ResolvedSource; readonly view: number; readonly part: "web" | "style" }) => Effect.gen(function* () {
  const { source, view, part } = input
  const unavailable = () => wired.viewSources.fail("unavailable", "later")
  if (!Number.isSafeInteger(view) || view < 0) {return yield* Effect.fail(unavailable())}
  const found = yield* resolveSource(wired.viewSources, state, source)
  const active = state.active.find((entry) => entry.installation.key.plugin === source.plugin)
  if (active === undefined || active.installation.installationId !== source.installationId ||
      active.installation.generationId !== source.generationId || active.installation.digest !== found.installation.digest) {
    return yield* Effect.fail(unavailable())
  }
  const selected = found.contribution.views?.find((_, index) => index === view)
  const path = part === "web" ? selected?.web : selected?.style
  const file = active.manifest.files.find((entry) => entry.path === path && entry.purpose === (part === "web" ? "view" : "style"))
  if (file === undefined || !Number.isSafeInteger(file.size) || file.size < 0 || file.size > 5 * 1024 * 1024) {
    return yield* Effect.fail(unavailable())
  }
  return { packageDigest: found.installation.digest, path: file.path, fileDigest: file.digest, size: file.size }
})
