import type { Problem } from "@extension-foundation/core"
import { isProcessRuntimeError } from "node-or-bun"
import { problem } from "./answer.ts"

/** A caller decision for this invocation, never a field read from the project. */
export interface ProjectExecution {
  /** The project, its dependencies and its tools may execute code. This is cooperative, without containment. */
  readonly trustProject?: boolean | undefined
  readonly signal?: AbortSignal | undefined
}

export const executionProblem = ({ trustProject, signal }: ProjectExecution): Problem | undefined => {
  if (trustProject !== true) return problem("project-trust-required", "--trust-project",
    "this command runs project code, dependencies and tools without hostile-code isolation",
    "review them first, then pass --trust-project or trustProject: true for this invocation")
  return signal?.aborted ? cancelled() : undefined
}

export const cancelled = (published: readonly string[] = []): Problem => {
  const retained = published.length === 0 ? "" : `. Complete files retained at ${published.join(", ")}`
  return problem("cancelled", "project", `the project command was cancelled${retained}`, "retry when ready")
}

export const processFailure = (error: unknown, at: string): Problem => {
  if (!isProcessRuntimeError(error)) throw error
  if (error.code === "cancelled") return cancelled()
  if (error.code === "cleanup") return problem("cleanup-failed", at,
    "completion of the project process could not be confirmed", "check the running processes before retrying")
  if (error.code === "output-limit" || error.code === "invalid-output") return badReport(at)
  return problem("load-failed", at, "the project process could not complete", "check the local runtime and project dependencies")
}

export const badReport = (at: string): Problem => problem("bad-report", at,
  "the project process did not supply one valid, complete result", "check the imported code and its output")
