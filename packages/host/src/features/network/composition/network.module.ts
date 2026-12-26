import { CallError, describeCapability, http } from "@extension-foundation/core"
import type { Json } from "@extension-foundation/core"
import { implement } from "@get-modular/effect"
import { Effect } from "effect"
import { Value } from "typebox/value"
import { nodeTransport, systemResolve } from "../adapters/node-request.ts"
import { sha256 } from "../adapters/sha256.ts"
import type { HttpInput, NetworkDependencies } from "../application/ports/request.ts"
import { runRequest } from "../application/use-cases/request.ts"
import type { Network } from "../contracts/network.ts"
import type { NetworkPorts } from "./network.contracts.ts"
import { networkDeclaration } from "./network.declaration.ts"

export const networkModule = implement<NetworkPorts>()(networkDeclaration, ({ settings, allow }) =>
  Effect.sync(() => {
    const info = describeCapability(http.request, sha256)
    const isInput = (value: Json): value is Json & HttpInput => Value.Check(info.input, value)
    const dependencies: NetworkDependencies = {
      allow: Object.freeze([...allow]),
      send: nodeTransport({ resolve: systemResolve }),
      secret: (key, subject, name, signal) => Effect.runPromise(settings.secret(key, subject, name), { signal }),
    }
    const list = Object.freeze([info])
    const network: Network = Object.freeze({
      list: () => list,
      run: async (id, input, origin) => {
        if (id !== info.id) {
          throw new CallError("unavailable", "never")
        }
        if (!isInput(input)) {
          throw new CallError("failed", "never", { reason: "network" })
        }
        return { ...await runRequest(dependencies, input, origin) }
      },
    } satisfies Network)
    return { instance: network, capabilities: { "extension-foundation/host/network": network } }
  }),
)
