import { implement } from "@get-modular/effect"
import { Effect } from "effect"
import { createInstance } from "../application/use-cases/create-instance.ts"
import { failures } from "./failures.ts"
import type { PluginInstancePorts } from "./plugin-instance.contracts.ts"
import { pluginInstanceDeclaration } from "./plugin-instance.declaration.ts"

export const pluginInstanceModule = implement<PluginInstancePorts>()(
  pluginInstanceDeclaration,
  ({ installation, manifest, ports, files }) =>
    Effect.map(Effect.context<never>(), (context) => {
      const exit = Effect.runPromiseExitWith(context)
      const instance = createInstance({
        installation,
        manifest,
        ports,
        files,
        failures,
        run: (effect, signal) => exit(effect, signal === undefined ? {} : { signal }),
      })
      return { instance, capabilities: {} }
    }),
)
