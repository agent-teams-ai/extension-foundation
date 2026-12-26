import { Effect } from "effect"
import { QuestionGone } from "../../questions/contracts/errors.ts"
import { InvalidValue, NotFound, RevisionChanged, StorageFailed } from "../../installations/contracts/errors.ts"
import { PackageRefused } from "../../packages/contracts/errors.ts"
import { CallFailed } from "../../plugin-instance/contracts/errors.ts"
import type { CommandFailure } from "../contracts/commands.ts"
import type { Failures } from "../application/ports/failures.ts"
import { HostError } from "../contracts/host-error.ts"

export const failures: Failures = Object.freeze({
  storage: (cause) => new StorageFailed({ cause }),
  revision: (target) => new RevisionChanged({ target }),
  notFound: (target) => new NotFound({ target }),
  refused: (code, detail) => new HostError(code, detail),
} satisfies Failures)

const published = (failure: unknown): failure is CommandFailure =>
  failure instanceof StorageFailed || failure instanceof RevisionChanged || failure instanceof NotFound ||
  failure instanceof InvalidValue || failure instanceof PackageRefused || failure instanceof CallFailed ||
  failure instanceof HostError

/** The use cases pass on what a neighbour failed with; anything outside the published set is a defect. */
export const asPublished = <A, E>(work: Effect.Effect<A, E>): Effect.Effect<A, CommandFailure> =>
  Effect.matchEffect(Effect.mapError(work, (failure) => (failure instanceof QuestionGone ? new HostError("gone") : failure)), {
    onFailure: (failure) => (published(failure) ? Effect.fail(failure) : Effect.die(failure)),
    onSuccess: (value) => Effect.succeed(value),
  })
