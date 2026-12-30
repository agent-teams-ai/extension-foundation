import type { SettingsContract as RootSettings } from "../../../src/index.ts"
import type { SettingsContract as RunSettings } from "../../../src/run.ts"
import type { SettingsContract as UiSettings } from "../../../src/ui.ts"
import type { SettingsContract as ReactSettings } from "../../../src/ui-react.ts"

type Same<A, B> = (<T>() => T extends A ? 1 : 2) extends (<T>() => T extends B ? 1 : 2) ? true : false
export const entriesMatch: [Same<RootSettings<{ title: string }>, RunSettings<{ title: string }>>,
  Same<RootSettings<{ title: string }>, UiSettings<{ title: string }>>,
  Same<RootSettings<{ title: string }>, ReactSettings<{ title: string }>>] = [true, true, true]
