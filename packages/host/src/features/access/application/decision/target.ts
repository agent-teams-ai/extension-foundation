import { canonicalJson } from "@extension-foundation/core"
import type { Json, JsonSchema, NeedUse } from "@extension-foundation/core"
import { Effect } from "effect"
import { Compile } from "typebox/compile"
import { withSettings } from "../../domain/covers.ts"
import type { Fields, ObjectSpec } from "../../domain/objects.ts"
import { isFields } from "../../domain/objects.ts"
import type { AccessFacts, Caller, TargetFacts } from "../ports/access.ts"
import type { Capability } from "../ports/capabilities.ts"
import { refused } from "./read.ts"
import type { Refused } from "./read.ts"

export interface Target {
  readonly id: string
  readonly kind: "capability" | TargetFacts["kind"]
  readonly plugin?: string
  readonly effect: TargetFacts["effect"]
  readonly important: boolean
  readonly readOnly?: true
  readonly object?: ObjectSpec
  readonly needs: TargetFacts["needs"]
  readonly input?: JsonSchema
  readonly capability?: Capability
}

const ofCapability = (capability: Capability): Target => ({
  id: capability.id,
  kind: "capability",
  effect: capability.effect,
  input: capability.input,
  important: capability.importance !== "ordinary",
  ...(capability.object === undefined ? {} : { object: capability.object }),
  needs: [],
  capability,
})

export interface Known {
  readonly capabilities: readonly Capability[]
  readonly facts: AccessFacts | undefined
}

export function findTarget({ capabilities, facts }: Known, id: string): Effect.Effect<Target, Refused> {
  const capability = capabilities.find((entry) => entry.id === id)
  if (capability !== undefined) {
    return Effect.succeed(ofCapability(capability))
  }
  const found = facts?.targets.find((entry) => entry.id === id)
  if (found === undefined) {
    return refused("unknown-target")
  }
  const { importance, ...rest } = found
  return Effect.succeed({ ...rest, important: importance !== "ordinary" })
}

/** The parts of a group, each a capability by itself; anything else is one unit. */
export function unitsOf(known: Known, target: Target): Effect.Effect<readonly Target[], Refused> {
  const parts = target.capability?.parts
  if (parts === undefined) {
    return Effect.succeed([target])
  }
  return parts.length === 0 ? refused("unknown-target") : Effect.forEach(parts, (id) => {
    const part = known.capabilities.find((entry) => entry.id === id)
    return part === undefined || part.parts !== undefined
      ? refused("unknown-target")
      : Effect.succeed({ ...ofCapability(part), important: target.important || part.importance !== "ordinary" })
  })
}

/** The uses of the contribution for this target; without one the request was never declared. */
export function declaredUses(
  facts: AccessFacts | undefined,
  request: { readonly caller: Caller; readonly takesPart: boolean; readonly target: string },
): Effect.Effect<readonly NeedUse[], Refused> {
  const { caller, takesPart, target } = request
  const entry = facts?.contributions.find((candidate) =>
    candidate.caller.contribution === caller.contribution && candidate.caller.plugin === caller.plugin)
  if (entry === undefined) {
    return refused("undeclared")
  }
  if (takesPart) {
    return entry.target === target ? Effect.succeed([{ id: target }]) : refused("undeclared")
  }
  const uses = entry.uses.filter((use) => use.id === target)
  return uses.length === 0 ? refused("undeclared") : Effect.succeed(uses)
}

/** A `handle` or `replace` of an operation: its needs are what the operation does for any caller. */
export function answersOperation(facts: AccessFacts | undefined, caller: Caller): boolean {
  const entry = facts?.contributions.find((candidate) =>
    candidate.caller.contribution === caller.contribution && candidate.caller.plugin === caller.plugin)
  return (entry?.action === "handle" || entry?.action === "replace")
    && facts?.targets.find(({ id }) => id === entry.target)?.kind === "operation"
}

/** A use that counts, with the settings put into its limit. */
export interface Use { readonly only?: Json }

const fitsSchema = (only: Json, capability: Capability, settings: Fields): Json | undefined => {
  const resolved = withSettings(only, settings)
  if (resolved === undefined || capability.only === undefined || !Compile(capability.only.schema).Check(resolved)) {
    return undefined
  }
  canonicalJson(resolved)
  return resolved
}

const namesSetting = (value: Json): boolean =>
  Array.isArray(value)
    ? value.some(namesSetting)
    : isFields(value) && (Object.hasOwn(value, "setting") || Object.values(value).some(namesSetting))

/** Uses with a limit the capability cannot take do not count; if none is left the request is refused. */
export function countedUses<E>(
  capability: Capability | undefined,
  uses: readonly NeedUse[],
  settings: Effect.Effect<Fields, E>,
): Effect.Effect<readonly Use[], E | Refused> {
  return Effect.gen(function* () {
    const required = capability?.only?.required === true
    const limited = uses.filter((use) => use.only !== undefined)
    const values = limited.some((use) => use.only !== undefined && namesSetting(use.only)) ? yield* settings : {}
    const counted = uses.flatMap((use): readonly Use[] => {
      if (use.only === undefined) {
        return required ? [] : [{}]
      }
      const only = capability === undefined ? undefined : fitsSchema(use.only, capability, values)
      return only === undefined ? [] : [{ only }]
    })
    if (counted.length === 0) {
      return yield* refused(required && limited.length === 0 ? "open-capability" : "bad-limit")
    }
    return counted
  })
}
