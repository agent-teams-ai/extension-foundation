import type { Effect, Scope } from "effect"
import type { Subject } from "../../installations/contracts/subject.ts"
import type { InvalidValue, StorageFailed } from "../../installations/contracts/errors.ts"
export interface Arrangement { readonly hidden: readonly string[]; readonly order: readonly string[] }
export interface PlaceChoices {
  readonly read: (area: string, by: Subject, place: string) => Effect.Effect<Arrangement, StorageFailed>
  readonly save: (area: string, by: Subject, place: string, value: Arrangement) => Effect.Effect<void, StorageFailed | InvalidValue>
  readonly changes: (area: string, listener: () => void) => Effect.Effect<void, never, Scope.Scope>
}
