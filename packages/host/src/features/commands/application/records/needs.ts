import type { Manifest } from "@extension-foundation/core"
import type { Names } from "../ports/permissions.ts"
import type { AreaState } from "./area-state.ts"

/** The manifest of a plugin that is about to be installed with current names, and what its needs miss. */
export function arriving(names: Names, state: AreaState, manifest: Manifest) {
  const others = state.active.map((plugin) => plugin.manifest).filter((other) => other.id !== manifest.id)
  const [current = manifest] = names.current([manifest, ...others]).manifests
  return { manifest: current, problems: names.check(state.area, current, others) }
}
