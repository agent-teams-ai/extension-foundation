import type { Json } from "@extension-foundation/core"
import type { DrawnComponent, ThemeSource, ViewHost } from "@extension-foundation/core/ui"
import type { ViewContext } from "@extension-foundation/core/run"
import type { PluginClient, ViewItem } from "../client/contracts.ts"
import type { ClientTimer } from "../client/options.ts"
import type { StyleOwner } from "./styles.ts"
import type { CreateComponent, ImageLease } from "./contracts.ts"

export type FailureReason = "error" | "timeout" | "no-view" | "component"
export interface Mounted { readonly update: (input: Json) => void; readonly close: () => void }
export type KitMount = (element: HTMLElement, ctx: ViewContext, host: ViewHost) => void | (() => void) | Promise<void | (() => void)>

/** A page owner holds a module reservation until the actual fixture realm retires. */
export interface PageReservation {
  readonly release: () => void
  /** Transfers custody to the page's realm owner; failure must leave custody with the caller. */
  readonly retainUntilRealmRetired: () => void
}
/** Trusted fixture policy, supplied explicitly; absent in unqualified production compositions. */
export interface FixturePolicy {
  /** Checks the exact installed source, digest and view against the fixture trust for this page lifetime.
   * The page owner closes its mounts before changing that trust; client source authority stays live. */
  readonly allows: (item: ViewItem, view: number) => boolean
  /** Reserves the asset and every page-owned copy before viewFile allocates it.
   * The page owner retains each grant until release or realm retirement, including failed cleanup. */
  readonly reserve: (part: "web" | "style", maximumBytes: number) => PageReservation | undefined
}
/** Exactly one explicitly supplied web route is active for this page. */
export type FixturePage = FixturePolicy & (
  /** Imports verified Kit-built bytes and revokes its Blob URL after import settles. */
  | { readonly load: (bytes: Uint8Array) => Promise<KitMount>; readonly loadFile?: never }
  /** Rechecks the exact current source and signal before import; revokes the one-use URL on settlement. */
  | { readonly load?: never; readonly loadFile: (item: ViewItem, view: number, part: "web", signal: AbortSignal) => Promise<KitMount> }
)
export interface PageSetup {
  readonly theme: ThemeSource
  readonly styles: StyleOwner
  readonly create?: CreateComponent
  /** Trusted native-field adapter; ordinary application components do not receive presentation metadata. */
  readonly createField?: (onFailure: (error: unknown) => void) => DrawnComponent | undefined
  readonly special?: readonly string[]
  readonly allowStyles?: (item: ViewItem) => readonly ("shared" | "own")[]
  readonly sheet?: string
  readonly timer?: ClientTimer
  /** Delivery policy of page actions; a browser delivers trusted events, tests may supply their own. */
  readonly trusted?: (event: Event) => boolean
  /** Application-drawn frames of windows; order, focus and Escape stay with the Host. */
  readonly windows?: import("./windows.ts").WindowFrames
  readonly reportError: (error: unknown) => void
  readonly fixture?: FixturePage
  /** Resolves only page-owner-approved media for this attachment; no implicit network access. */
  readonly image?: (item: ViewItem, view: number, source: string) => ImageLease | undefined
}
export interface MountOptions {
  readonly client: PluginClient; readonly item: ViewItem; readonly input: Json; readonly element: HTMLElement
  readonly page: PageSetup; readonly failed: (reason: FailureReason) => void
  /** The element an `around` view wraps, given to the view as `ctx.ui.content`. */
  readonly content?: HTMLElement
  /** One successful drawing of this attempt: the view mounted and drew at least once. */
  readonly drawn?: () => void
}
export { mountView } from "./mount-view.ts"
export { attachSpot } from "./spots.ts"
export type { SpotOptions, SpotPoint, SpotWay } from "./spots.ts"
export { createStyleOwner } from "./styles.ts"
export type { StyleOwner } from "./styles.ts"
export type { CreateComponent, ImageLease } from "./contracts.ts"
export { openQuestion } from "./windows.ts"
export type { WindowFrame, WindowFrames } from "./windows.ts"
export type * from "../client/index.ts"
