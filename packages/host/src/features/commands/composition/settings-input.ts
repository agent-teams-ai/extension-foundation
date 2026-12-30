import { canonicalJson } from "@extension-foundation/core"
import type { Json } from "@extension-foundation/core"
import type { SettingsEdit, ShownOrigins } from "../../settings/contracts/settings.ts"
import type { Subject } from "../../installations/contracts/subject.ts"

const editOwner = (edit: { readonly expected?: { readonly owner?: unknown } } | null | undefined): unknown => edit?.expected?.owner

/** Detached at submission, before waiting for the area permit. A caller cannot change the admitted payload. */
export function settingsInput(values: { readonly [name: string]: Json }, shown?: ShownOrigins) {
  try {
    return JSON.parse(canonicalJson({ values, ...(shown === undefined ? {} : { shown }) })) as {
      readonly values: { readonly [name: string]: Json }; readonly shown?: ShownOrigins
    }
  } catch {
    return
  }
}

export function settingsEditInput(edit: SettingsEdit): SettingsEdit | undefined {
  try {
    if (editOwner(edit) !== "person" && editOwner(edit) !== "everyone") {return}
    return JSON.parse(canonicalJson({ expected: { ...edit.expected }, values: edit.values,
      ...(edit.shown === undefined ? {} : { shown: edit.shown }) })) as SettingsEdit
  } catch {
    return
  }
}

export const settingsSubject = (by: Subject): Subject => ({
  kind: by.kind, id: by.id, ...(by.for === undefined ? {} : { for: by.for }),
})
