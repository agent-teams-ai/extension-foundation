import type { Json } from "@extension-foundation/core"
import { Effect } from "effect"
import { isFields } from "../../domain/objects.ts"
import type { Fields } from "../../domain/objects.ts"
import type { AccessFacts, AccessRequest, Flows } from "../ports/access.ts"
import type { Capabilities } from "../ports/capabilities.ts"
import type { Diagnostics } from "../ports/diagnostics.ts"
import type { Grants, PluginKey } from "../ports/grants.ts"
import type { Draft, Questions } from "../ports/questions.ts"
import type { Rights } from "../ports/rights.ts"
import type { PluginSettings } from "../ports/settings.ts"
import { guarded, refused } from "./read.ts"
import type { Refused } from "./read.ts"
import type { Known } from "./target.ts"

export interface Env {
  readonly rights: Rights
  readonly grants: Grants
  readonly questions: Questions
  readonly capabilities: Capabilities
  readonly settings: PluginSettings
  readonly diagnostics: Diagnostics
  readonly sha256: (text: string) => string
  readonly facts: Map<string, AccessFacts>
  readonly flows: Map<string, Flows>
}

type PluginGrants = Effect.Success<ReturnType<Grants["of"]>>

/** What one decision has seen and collected. */
export interface Run {
  readonly env: Env
  readonly request: AccessRequest
  readonly known: Known
  readonly flows: Flows | undefined
  readonly excluded: ReadonlySet<string>
  readonly missing: Draft[]
  /** One-time grants to take, with the plugin they belong to. */
  readonly once: Map<string, PluginKey>
  /** Inner calls that are judged already. */
  readonly seen: Set<string>
  readonly grants: Map<string, PluginGrants>
  readonly settings: Map<string, Fields>
}

export const startRun = (env: Env, request: AccessRequest, excluded: ReadonlySet<string>): Effect.Effect<Run, Refused> =>
  Effect.map(guarded(() => Effect.sync(() => env.capabilities.list())), (capabilities) => ({
    env,
    request,
    known: { capabilities, facts: env.facts.get(request.area) },
    flows: env.flows.get(request.area),
    excluded,
    missing: [],
    once: new Map(),
    seen: new Set(),
    grants: new Map(),
    settings: new Map(),
  }))

export function grantsOf(run: Run, key: PluginKey): Effect.Effect<PluginGrants, Refused> {
  const known = run.grants.get(key.plugin)
  if (known !== undefined) {
    return Effect.succeed(known)
  }
  return Effect.flatMap(guarded(() => run.env.grants.of(key), "storage"), (found) => {
    if (!Array.isArray(found.grants) || !Array.isArray(found.trusted)) {
      return refused("port")
    }
    run.grants.set(key.plugin, found)
    return Effect.succeed(found)
  })
}

export function settingsOf(run: Run, plugin: string): Effect.Effect<Fields, Refused> {
  const known = run.settings.get(plugin)
  if (known !== undefined) {
    return Effect.succeed(known)
  }
  const { area, cause } = run.request
  const read = guarded<Json>(() => run.env.settings.read({ area, plugin }, cause.subject), "storage")
  return Effect.flatMap(read, (values) => {
    if (!isFields(values)) {
      return refused("port")
    }
    run.settings.set(plugin, values)
    return Effect.succeed(values)
  })
}
