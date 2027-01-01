import { Effect } from "effect"
import type { CommandFailure } from "../contracts/commands.ts"
import { asPublished } from "./failures.ts"

/** Refuses once the Host is closed. */
export interface Gate {
  readonly current: () => boolean
  readonly open: Effect.Effect<void, CommandFailure>
}
export interface Turns {
  readonly gate: Gate
  /** One change of the area at a time. */
  readonly changing: <A, E>(work: Effect.Effect<A, E>) => Effect.Effect<A, CommandFailure>
}

/** A read, refused after `close`. */
export const reading = <A, E>(gate: Gate, work: Effect.Effect<A, E>) => Effect.andThen(gate.open, asPublished(work))
