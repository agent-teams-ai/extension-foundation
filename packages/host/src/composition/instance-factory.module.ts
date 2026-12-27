import type { CapabilitiesOf } from "@get-modular/assembly"
import { implement } from "@get-modular/effect"
import { Context, Effect, Layer } from "effect"
import type {
  InstanceFactoryContract,
  PluginFilesContract,
} from "../features/plugin-instance/composition/plugin-instance.contracts.ts"
import { StartFailed } from "../features/plugin-instance/contracts/errors.ts"
import type { InstanceFactory } from "../features/plugin-instance/contracts/instance-factory.ts"
import { instanceFactoryDeclaration } from "./instance-factory.declaration.ts"
import { InstanceRoots, preparePluginInstance } from "./plugin-instance.root.ts"

export interface InstanceFactoryPorts extends CapabilitiesOf<typeof InstanceFactoryContract | typeof PluginFilesContract> {}

export const instanceFactoryModule = implement<InstanceFactoryPorts>()(instanceFactoryDeclaration, ({ files }) =>
  Effect.gen(function* () {
    // The template is prepared once; every start builds it anew in the Scope of its instance.
    const result = yield* Effect.promise(() => preparePluginInstance())
    if (result.status !== "prepared") {
      return yield* Effect.die(new Error("the plugin-instance composition is invalid"))
    }
    const factory: InstanceFactory = Object.freeze({
      create: (value, manifest, ports) => {
        const inputs = {
          installation: { "extension-foundation/host/plugin-installation": value },
          manifest: { "extension-foundation/host/plugin-manifest": manifest },
          ports: { "extension-foundation/host/plugin-ports": ports },
          files: { "extension-foundation/host/files": files },
        }
        return Layer.build(result.prepared.layer(InstanceRoots, { inputs })).pipe(
          Effect.map((built) => Context.get(built, InstanceRoots).instance),
          Effect.mapError((cause) => new StartFailed({ reason: "failed", cause })),
        )
      },
    } satisfies InstanceFactory)
    return { instance: factory, capabilities: { "extension-foundation/host/instance-factory": factory } }
  }),
)
