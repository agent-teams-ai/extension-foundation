import { Layer } from "effect"
import type { HostOptions } from "./features/commands/contracts/host.ts"
import type { Host } from "./public-host.ts"
import { nodeTransport, systemResolve } from "./features/network/adapters/node-request.ts"
import { schedule } from "./features/running/index.ts"
import { openHostRuntime } from "./open-host-runtime.ts"

/** Opens the application Host with its production transport and clock. */
export async function openHost(options: HostOptions): Promise<Host> {
  return (await openHostRuntime(options, Layer.empty, { send: nodeTransport({ resolve: systemResolve }), schedule })).host
}
