import { env, execPath } from "node:process"
import { createProcessExecutor, isProcessRuntimeError } from "node-or-bun"
import type { ProcessRunResult } from "node-or-bun"
import { createNodeProcessAdapter } from "node-or-bun/node"

const executor = createProcessExecutor(createNodeProcessAdapter())

export interface NodeRun {
  readonly args: readonly string[]
  readonly cwd: string
  readonly limitMs: number
  /** Gets what the process wrote before the limit ended it. */
  readonly onTimeout?: (stdout: string) => void
}

const environment = (): Record<string, string> =>
  Object.fromEntries(Object.entries(env).flatMap(([name, value]) => value === undefined ? [] : [[name, value] as const]))

/** Runs Node and waits until the process is gone. `undefined`: it did not end within the limit. */
export async function runNode({ args, cwd, limitMs, onTimeout }: NodeRun): Promise<ProcessRunResult | undefined> {
  try {
    const result = await executor.run({
      command: execPath, args, cwd, environment: environment(),
      timeoutMs: limitMs, maxCaptureBytesTotal: 4 * 1024 * 1024,
    })
    return result
  } catch (error) {
    if (isProcessRuntimeError(error) && error.code === "timeout") {
      onTimeout?.(error.output?.stdout ?? "")
      return undefined
    }
    throw error
  }
}
