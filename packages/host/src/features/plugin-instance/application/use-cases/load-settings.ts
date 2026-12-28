import type { NeedUse } from "@extension-foundation/core"
import { Cause as EffectCause, Exit } from "effect"
import type * as Port from "../ports/instance.ts"

const bindsSetting = (use: NeedUse): boolean =>
  typeof use.on === "object" && Object.values(use.on).some((bound) => typeof bound !== "string")

interface Sources {
  readonly run: Port.Run
  readonly ports: Port.Ports
  readonly failures: Port.Failures
}

/** The settings the run needs, read before its code starts; `undefined` if it needs none. */
export async function loadSettings(
  { run, ports, failures }: Sources,
  uses: readonly NeedUse[],
  from: { readonly key: Port.CapturedInstallationKey; readonly subject: Port.Subject },
  signal: AbortSignal,
): Promise<Port.Settings | undefined> {
  if (!uses.some((use) => use.id === "host/settings" || bindsSetting(use))) {
    return undefined
  }
  const exit = await run(ports.settings(from.key, from.subject), signal)
  if (Exit.isSuccess(exit)) {
    return exit.value
  }
  if (EffectCause.hasInterruptsOnly(exit.cause)) {
    throw failures.call("cancelled", "later")
  }
  throw failures.call("failed", failures.isStorage(EffectCause.squash(exit.cause)) ? "later" : "never")
}
