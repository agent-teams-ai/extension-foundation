import type { Manifest, ManifestContribution, NeedUse } from "@extension-foundation/core"

/** The handler of an operation gets the uses of the operation if it declares any. */
export function usesOf(manifest: Manifest, entry: ManifestContribution): readonly NeedUse[] {
  const operation = entry.action === "handle" ? manifest.opens.operations.find(({ id }) => id === entry.target) : undefined
  return operation !== undefined && operation.uses.length > 0 ? operation.uses : entry.uses
}

/**
 * Whether a handler or replacement must not write state. An own read-only operation always is; else the caller says
 * what the operation declares, and a target that neither knows is read-only.
 */
export function answersReadOnly(
  manifest: Manifest,
  { action, target }: ManifestContribution,
  declared: boolean | undefined,
): boolean {
  if (action === "collect") {return true}
  if (action !== "handle" && action !== "replace") {
    return false
  }
  const own = manifest.opens.operations.find(({ id }) => id === target)
  return own?.readOnly === true || (declared ?? own === undefined)
}
