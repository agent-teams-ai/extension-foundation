import { tmpdir } from "node:os"
import { dirname } from "node:path"
import { env, execPath, platform } from "node:process"
import { createProcessExecutor, isProcessRuntimeError } from "node-or-bun"
import type { ProcessRunResult } from "node-or-bun"
import { createNodeProcessAdapter } from "node-or-bun/node"

const executor = createProcessExecutor(createNodeProcessAdapter())

export interface NodeRun {
  readonly args: readonly string[]
  readonly cwd: string
  readonly limitMs: number
  readonly signal?: AbortSignal | undefined
  /** Only an explicit registry lookup needs npm's registry and cache settings. */
  readonly registry?: true
  /** Gets what the process wrote before the limit ended it. */
  readonly onTimeout?: (stdout: string) => void
}

// The adapter replaces the environment. No shell paths, preloads, proxies or credentials.
const environment = (registry: boolean): Record<string, string> => {
  const temp = tmpdir()
  const { SystemRoot } = env
  const base = {
    PATH: dirname(execPath), TMPDIR: temp, TEMP: temp, TMP: temp,
    ...(platform === "win32" && SystemRoot ? { SystemRoot } : {}),
  }
  if (!registry) return base
  const { npm_config_registry, npm_config_cache } = env
  return {
    ...base,
    ...(npm_config_registry === undefined ? {} : { npm_config_registry }),
    ...(npm_config_cache === undefined ? {} : { npm_config_cache }),
  }
}

/** Runs Node and waits until the process is gone. `undefined`: it did not end within the limit. */
export async function runNode({ args, cwd, limitMs, onTimeout, signal, registry }: NodeRun): Promise<ProcessRunResult | undefined> {
  try {
    return await executor.run({
      command: execPath, args, cwd, environment: environment(registry === true),
      strictUtf8: true, ...(signal === undefined ? {} : { signal }),
      timeoutMs: limitMs, maxCaptureBytesTotal: 4 * 1024 * 1024,
    })
  } catch (error) {
    if (isProcessRuntimeError(error) && error.code === "timeout") {
      onTimeout?.(error.output?.stdout ?? "")
      return undefined
    }
    throw error
  }
}
