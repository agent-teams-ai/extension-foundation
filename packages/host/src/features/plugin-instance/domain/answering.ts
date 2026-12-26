import type { Manifest, ManifestContribution, NeedUse } from "@extension-foundation/core"

/** The handler of an operation gets the uses of the operation if it declares any. */
export function usesOf(manifest: Manifest, entry: ManifestContribution): readonly NeedUse[] {
  const operation = entry.action === "handle" ? manifest.opens.operations.find(({ id }) => id === entry.target) : undefined
  return operation !== undefined && operation.uses.length > 0 ? operation.uses : entry.uses
}

/** A handler or replacement of an own operation that only reads. */
export function answersReadOnly(manifest: Manifest, { action, target }: ManifestContribution): boolean {
  return (action === "handle" || action === "replace") &&
    manifest.opens.operations.some(({ id, readOnly }) => id === target && readOnly === true)
}
