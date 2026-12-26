import type { Problem } from "@extension-foundation/core"

export interface Answer {
  readonly ok: boolean
  /** False when problems or warnings were cut. */
  readonly complete: boolean
  readonly problems: readonly Problem[]
  readonly warnings: readonly Problem[]
}

export interface PackAnswer extends Answer {
  readonly file?: string
  readonly digest?: string
  readonly contract?: string
}

const maximumCount = 100
const maximumBytes = 256 * 1024

export const problem = (code: string, at: string, message: string, fix: string): Problem => ({ code, at, message, fix })

const size = (answer: Answer): number => Buffer.byteLength(JSON.stringify(answer))

/** At most 100 problems and 100 warnings in at most 256 KB; warnings are cut first. */
export function answerOf(problems: readonly Problem[], warnings: readonly Problem[] = []): Answer {
  const kept = problems.slice(0, maximumCount)
  const noted = warnings.slice(0, maximumCount)
  const answer = (): Answer => ({
    ok: problems.length === 0,
    complete: kept.length === problems.length && noted.length === warnings.length,
    problems: kept,
    warnings: noted,
  })
  while (size(answer()) > maximumBytes && kept.length + noted.length > 0) {
    if (noted.pop() === undefined) kept.pop()
  }
  return answer()
}
