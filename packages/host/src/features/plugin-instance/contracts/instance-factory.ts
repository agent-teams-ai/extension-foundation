import type { Json, Manifest } from "@extension-foundation/core"
import type { Effect, Scope } from "effect"
import type { Installation, PluginKey } from "../../installations/contracts/installations.ts"
import type { PluginStates } from "../../installations/contracts/plugin-states.ts"
import type { Subject } from "../../installations/contracts/subject.ts"
import type { CallFailed, StartFailed } from "./errors.ts"

export interface Cause { readonly activity: string; readonly root: string; readonly depth: number; readonly deadline: number; readonly subject: Subject }  // deadline: ms of the Effect Clock
export interface Invocation { readonly input?: Json; readonly next?: (input: Json) => Promise<Json> }
export interface PluginPorts {
  readonly call: (caller: PluginKey, target: string, input: Json, cause: Cause) => Effect.Effect<Json, CallFailed>
  readonly states: PluginStates
}
export interface PluginInstance { readonly invoke: (contribution: string, invocation: Invocation, cause: Cause, signal: AbortSignal) => Promise<unknown> }  // rejects with CallFailed
export interface InstanceFactory { readonly create: (value: Installation, manifest: Manifest, ports: PluginPorts) => Effect.Effect<PluginInstance, StartFailed, Scope.Scope> }
