import type { Effect } from "effect"
import type { Failure } from "./failures.ts"
import type { PluginKey } from "./records.ts"

export interface ReuseSettingsFacts {
  readonly operation: string; readonly choice: string; readonly installationId: string
  readonly archive: { readonly installationId: string; readonly revision: number; readonly digest: string; readonly data: string }
}
export interface ReuseSettings {
  readonly reuse: (key: PluginKey, request: { readonly archiveInstallationId: string; readonly archiveRevision: number; readonly installationId: string; readonly operation: string },
    authorize: (facts: ReuseSettingsFacts) => Promise<boolean>) => Effect.Effect<void, Failure>
  readonly retire: (key: PluginKey, request: { readonly installationId: string; readonly what: "all" | "secrets" }) => Effect.Effect<void, Failure>
}
