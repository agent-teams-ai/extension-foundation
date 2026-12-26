import { isDescribed, isListed } from "../contract/index.ts"
import type { AnyCap, Unlimited } from "../contract/index.ts"
import type { EffectKind, JsonSchema } from "../manifest/index.ts"
import type { Needed } from "./definitions.ts"
import { contractOf, jsonSchemaOf } from "./schemas.ts"

interface ObjectFields { readonly type: string; readonly id: readonly string[]; readonly revision?: string }

/** A capability as the application lists it, made from the same definition that plugins import. */
export interface DescribedCapability {
  readonly id: string
  readonly effect: EffectKind
  readonly input: JsonSchema
  readonly output: JsonSchema
  readonly contract: string
  readonly object?: { readonly type: string; readonly id: readonly string[] }
  readonly returns?: { readonly type: string; readonly id: readonly string[]; readonly revision?: string }
  /** The output was made with `listed(...)`. */
  readonly listed?: true
  readonly only?: { readonly schema: JsonSchema; readonly required: boolean }
  readonly renamedFrom?: readonly string[]
}

interface CapabilitySource extends Needed {
  readonly effect: EffectKind
  readonly object?: ObjectFields
  readonly returns?: ObjectFields
  readonly only?: { readonly schema?: unknown; readonly required?: true }
}

const isCapability = (value: unknown): value is CapabilitySource => isDescribed(value) && value.kind === "capability"

const objectFields = ({ type, id, revision }: ObjectFields): ObjectFields =>
  ({ type, id: [...id], ...(revision === undefined ? {} : { revision }) })

/** An open-ended capability has no limit yet and is still one the application answers. */
export function describeCapability(definition: AnyCap | Unlimited<string, string, never, unknown>, sha256: (text: string) => string): DescribedCapability {
  const source: unknown = definition
  if (!isCapability(source)) {
    throw new TypeError("expected a capability definition")
  }
  const { id, effect, input, output, object, returns, only, renamedFrom } = source
  return {
    id,
    effect,
    input: jsonSchemaOf(input),
    output: jsonSchemaOf(output),
    contract: contractOf(sha256, source),
    ...(object === undefined ? {} : { object: { type: object.type, id: [...object.id] } }),
    ...(returns === undefined ? {} : { returns: objectFields(returns) }),
    ...(isListed(output) ? { listed: true as const } : {}),
    ...(only === undefined ? {} : { only: { schema: jsonSchemaOf(only.schema), required: only.required === true } }),
    ...(renamedFrom === undefined ? {} : { renamedFrom: [...renamedFrom] }),
  }
}
