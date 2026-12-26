// What the application sees of a grant; nothing here needs Effect.
import type { Json } from "@extension-foundation/core"
import type { ObjectId } from "../../installations/contracts/object.ts"
import type { Subject } from "../../installations/contracts/subject.ts"

export interface Grant {
  readonly id: string; readonly contribution: string; readonly target: string; readonly object: ObjectId | "every"
  readonly for: string                                 // "everyone", or a person written "person:<id>"
  readonly answer: "yes" | "no"; readonly lasts: "once" | "session" | "always"
  readonly limit?: Json; readonly reads?: readonly string[]; readonly sends?: readonly string[]     // consent to every pair of the two lists
  readonly input?: string; readonly root?: string      // only "once": digest of the input; the root activity that used it
  readonly takesPart?: true                            // consent to take part in `target`, not to call it
  readonly by: Subject; readonly at: number
}
