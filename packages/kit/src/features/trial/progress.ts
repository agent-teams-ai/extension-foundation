import { constants } from "node:fs"
import { lstat, open } from "node:fs/promises"
import { join } from "node:path"
import type { Problem } from "@extension-foundation/core"
import { problem } from "../authoring/index.ts"
import type { TryAnswer } from "./types.ts"

/** A cursor is diagnostic only. Read the parent-selected regular file after child termination. */
async function lastStep(directory: string): Promise<string | undefined> {
  const path = join(directory, "progress.json")
  const observed = await lstat(path).catch(() => undefined)
  if (!observed?.isFile() || observed.nlink !== 1 || observed.size > 4096) return undefined
  const file = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW).catch(() => undefined)
  if (!file) return undefined
  try {
    const before = await file.stat()
    if (!before.isFile() || before.nlink !== 1 || before.size > 4096 || before.dev !== observed.dev || before.ino !== observed.ino) return undefined
    const bytes = Buffer.alloc(4097)
    const { bytesRead } = await file.read(bytes, 0, bytes.length, 0)
    if (bytesRead > 4096) return undefined
    const text = bytes.subarray(0, bytesRead).toString("utf8")
    const after = await file.stat()
    if (before.size !== after.size || before.mtimeMs !== after.mtimeMs) return undefined
    const value: unknown = JSON.parse(text)
    if (typeof value !== "object" || value === null || Object.keys(value).length !== 2 || !("kind" in value)
      || value.kind !== "trial-progress" || !("at" in value) || typeof value.at !== "string") return undefined
    return /^(?:steps\[[0-9]{1,6}\]|schedules)$/u.test(value.at) ? value.at : undefined
  } catch { return undefined } finally { await file.close() }
}

/** A lost final report always fails, independently of the plan's expected refusal. */
export async function endedAnswer(directory: string, code: "timeout" | "process-ended", warnings: readonly Problem[], permissions: TryAnswer["permissions"]): Promise<TryAnswer> {
  const at = await lastStep(directory)
  const fix = "make this step finish without exiting the process"
  return {
    ok: false, complete: true, warnings,
    problems: [problem(code, at ?? "trial", "the trial ended without a complete result", fix)],
    steps: at === undefined ? [] : [{ ok: false, at, code, fix, questions: [], capabilities: [], state: [], diagnostics: [] }],
    omitted: { steps: 0, entries: 0 }, profile: "trusted-local-project", permissions,
  }
}
