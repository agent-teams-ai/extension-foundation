import type { Json, JsonSchema, Prepared } from "@extension-foundation/core"
import type { Ui } from "@extension-foundation/core/ui"
import type { ViewContext } from "@extension-foundation/core/run"
import type { ObjectId, Permissions, PluginView, Questionnaire } from "../features/commands/contracts/host.ts"
import type { PageCommands, SettingsPart, ViewItem } from "../features/connections/contracts/messages.ts"
import type { SettingsOwner } from "../features/settings/contracts/review.ts"

/** Unknown until the current connection has delivered an authorized snapshot. */
export interface Live<T> {
  readonly read: () => T | undefined
  readonly watch: (listener: () => void) => () => void
}
export interface Transport {
  readonly open: (on: { readonly message: (text: string) => void; readonly closed: () => void }) => {
    readonly send: (text: string) => void
    readonly close: () => void
  }
}
export interface ViewAttachment { readonly ctx: ViewContext; readonly close: () => void }
/** S8 defines the shared surface. V3 supplies its plain Get Modular implementation. */
export interface PluginClient {
  readonly status: Live<"connecting" | "open" | "refused-format" | "closed">
  readonly plugins: Live<readonly PluginView[]>
  readonly questions: Live<Questionnaire>
  readonly commands: Live<readonly ViewItem[]>
  readonly permissions: (plugin: string) => Live<Permissions>
  readonly settings: (plugin: string, owner: SettingsOwner) => Live<SettingsPart>
  readonly place: (id: string) => Live<readonly ViewItem[]>
  readonly do: PageCommands
  readonly run: (item: ViewItem, input: Json) => Promise<Json>
  readonly runPrepared: (prepared: Prepared) => Promise<Json>
  readonly setOpen: (objects: readonly ObjectId[]) => void
  readonly view: (item: ViewItem, input: Json, ui: Ui) => ViewAttachment
  readonly viewFile: (item: ViewItem, view: number, part: "web" | "style", signal: AbortSignal) => Promise<Uint8Array>
  readonly close: () => void
}
export interface FormField {
  readonly name: string
  readonly title: string
  readonly kind: "text" | "long-text" | "date" | "choice" | "number" | "integer" | "boolean"
  readonly required: boolean
  readonly choices?: readonly Json[]
}
export type FormValue = { readonly ok: true; readonly value: Json } | { readonly ok: false; readonly errors: { readonly [name: string]: "required" | "format" } }
export type FormOf = (schema: JsonSchema, known?: Json) => readonly FormField[] | undefined
export type { PageCommands, SettingsPart, ViewFrom, ViewItem } from "../features/connections/contracts/messages.ts"
