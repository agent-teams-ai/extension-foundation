import type { EffectKind } from "@extension-foundation/core"
import type { Subject } from "../../domain/covers.ts"
import type { ObjectId } from "../../domain/objects.ts"

export interface RightsQuestion { readonly action: string; readonly effect: EffectKind; readonly object?: ObjectId }
export interface Rights {
  /** Optional monotonic area revision for collection: change policy and revision atomically. */
  readonly revision?: (area: string) => number
  readonly may: (subject: Subject, area: string, questions: readonly RightsQuestion[]) => Promise<readonly boolean[]>
  readonly containers: (area: string, object: ObjectId) => Promise<readonly ObjectId[]>
  readonly background: (area: string, plugin: string, installedBy: Subject) => Promise<Subject | undefined>
}
