import { checkPackageContents } from "@extension-foundation/core"
import { Effect } from "effect"
import type { Contents } from "../../domain/contents.ts"
import { packageLimits } from "../../domain/limits.ts"
import type { Failures, PackageFailure } from "../ports/failures.ts"
import type { OpenDependencies, Source } from "../ports/sources.ts"

export type Opening = OpenDependencies & { readonly failures: Failures }

/** Ends with an interruption when the caller aborts, also while a source ignores the signal. */
const aborted = (signal: AbortSignal): Effect.Effect<never> =>
  Effect.callback<never>((resume) => {
    const interrupt = (): void => {
      resume(Effect.interrupt)
    }
    if (signal.aborted) {
      interrupt()
      return
    }
    signal.addEventListener("abort", interrupt, { once: true })
    return Effect.sync(() => {
      signal.removeEventListener("abort", interrupt)
    })
  })

const download = ({ failures }: Opening, source: Source, reference: string, signal: AbortSignal) =>
  Effect.tryPromise({
    try: (interrupted) => source.read(reference, AbortSignal.any([signal, interrupted])),
    catch: (cause) => failures.known(cause) ?? failures.refuse("offline"),
  }).pipe(
    Effect.timeoutOrElse({
      duration: `${packageLimits.downloadSeconds} seconds`,
      orElse: () => Effect.fail(failures.refuse("offline")),
    }),
  )

const sourceOf = ({ sources, failures }: Opening, reference: string): Effect.Effect<Source, PackageFailure> => {
  const colon = reference.indexOf(":")
  const source = colon < 0 ? undefined : sources.get(reference.slice(0, colon))
  return source === undefined ? Effect.fail(failures.refuse("unknown-source")) : Effect.succeed(source)
}

export const openPackage = (
  opening: Opening,
  reference: string,
  signal: AbortSignal,
): Effect.Effect<Contents, PackageFailure> => {
  const { failures, unpack, sha256 } = opening
  const opened = Effect.gen(function*() {
    const source = yield* sourceOf(opening, reference)
    const archive = yield* download(opening, source, reference, signal)
    if (archive.length > packageLimits.archiveBytes) {
      return yield* Effect.fail(failures.refuse("too-large"))
    }
    const unpacked = yield* Effect.promise(() => unpack(archive))
    if ("code" in unpacked) {
      return yield* Effect.fail(failures.refuse(unpacked.code))
    }
    const checked = checkPackageContents(unpacked.files, sha256)
    if ("refusal" in checked) {
      return yield* Effect.fail(failures.refuse(checked.refusal.code, checked.refusal.problems))
    }
    return checked.contents
  })
  return Effect.raceFirst(opened, aborted(signal))
}
