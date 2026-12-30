import type { Json, Manifest } from "@extension-foundation/core"
import type { Effect, Scope } from "effect"
import type { PluginSettings } from "../../settings/contracts/settings.ts"
import type { Installation } from "../../installations/contracts/installations.ts"
import type { ObjectId } from "../../installations/contracts/object.ts"
import type { PluginStates } from "../../installations/contracts/plugin-states.ts"
import type { Caller, Subject } from "../../installations/contracts/subject.ts"
import type { CallFailed, StartFailed } from "./errors.ts"

export interface Cause { readonly activity: string; readonly root: string; readonly depth: number; readonly deadline: number; readonly subject: Subject; readonly open?: readonly ObjectId[] }  // deadline: ms of the Effect Clock; open: objects open on the screen, only from the entry point
/** Host-private invocation: authority never enters plugin input, SDK context or an untrusted message.
 * `readOnly` is the declared one of the operation answered; unknown is read-only for a foreign target. */
export interface Invocation { readonly input?: Json; readonly next?: (input: Json) => Promise<Json>; readonly readOnly?: boolean; readonly authority?: () => boolean }
/** Host-private capability, never part of plugin input, Cause, SDK context or an untrusted message. */
export interface RootLease { readonly identity: object; readonly retain: () => RootLease; readonly release: () => void }
export interface InstanceInvocation extends Invocation { readonly lifetime: RootLease }
export interface CapturedInstallationKey { readonly area: string; readonly plugin: string; readonly installationId: string }
export interface CallScope { readonly cause: Cause; readonly lifetime: RootLease; readonly installationId: string; readonly authority?: () => boolean }
export interface PluginPorts {
  /** The area comes from the closure that builds the ports. */
  readonly call: (caller: Caller, target: string, input: Json, scope: CallScope) => Effect.Effect<Json, CallFailed>
  readonly states: PluginStates
  /** A state of another plugin, read as the contribution: `GuardedStates.readForeign`. */
  readonly readForeign: (caller: Caller, state: string, itemKey: Json | undefined, cause: Cause) => Effect.Effect<Json, CallFailed>
  /** The settings of the plugin as the subject of a cause reads them; `PluginSettings.read`. */
  readonly settings: (key: CapturedInstallationKey, subject: Subject) => ReturnType<PluginSettings["read"]>
}
export interface PluginInstance { readonly invoke: (contribution: string, invocation: InstanceInvocation, cause: Cause, signal: AbortSignal) => Promise<unknown> }  // rejects with CallFailed
export interface InstanceFactory { readonly create: (value: Installation, manifest: Manifest, ports: PluginPorts) => Effect.Effect<PluginInstance, StartFailed, Scope.Scope> }
