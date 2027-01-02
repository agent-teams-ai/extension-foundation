import type { EffectKind } from "@extension-foundation/core"
import type { ObjectId } from "../../installations/contracts/object.ts"
import type { Subject } from "../../installations/contracts/subject.ts"

export interface RightsQuestion { readonly action: string; readonly effect: EffectKind; readonly object?: ObjectId }  // capability, event or state ID, or "host/manage"
/** Implemented by the application. */
export interface Rights {
  /** Optional monotonic area revision for collection: change policy and revision atomically. */
  readonly revision?: (area: string) => number
  readonly may: (subject: Subject, area: string, questions: readonly RightsQuestion[]) => Promise<readonly boolean[]>
  readonly containers: (area: string, object: ObjectId) => Promise<readonly ObjectId[]>                               // nearest first
  readonly background: (area: string, plugin: string, installedBy: Subject) => Promise<Subject | undefined>
}
