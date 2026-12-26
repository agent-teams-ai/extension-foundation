import { choose } from "../application/use-cases/choose.ts"
import { install } from "../application/use-cases/install.ts"
import { previewPackage } from "../application/use-cases/preview-package.ts"
import { removePlugin } from "../application/use-cases/remove-plugin.ts"
import { setEnabled } from "../application/use-cases/set-enabled.ts"
import { ordering, picking } from "../domain/choices.ts"
import type { AreaState } from "../application/records/area-state.ts"
import type { AreaCommands } from "../contracts/commands.ts"
import { reading } from "./gate.ts"
import type { Turns } from "./gate.ts"
import type { Wired } from "./wiring.ts"

type PluginCommands = Pick<AreaCommands, "preview" | "install" | "enable" | "disable" | "remove" | "choose" | "order">

/** The commands that install, switch and choose plugins. */
export function pluginCommands(wired: Wired, state: AreaState, { gate, changing }: Turns): PluginCommands {
  const { names, summary } = wired.neighbours
  return {
    preview: (source) => reading(gate, previewPackage(wired.sources, { state, names, summary }, source)),
    install: (preview, by) => changing(install(wired, state, { preview, by })),
    enable: (plugin, revision, by) => changing(setEnabled(wired, state, { plugin, revision, enabled: true, by })),
    disable: (plugin, revision, by) => changing(setEnabled(wired, state, { plugin, revision, enabled: false, by })),
    remove: (plugin, revision, data, by) => changing(removePlugin(wired, state, { plugin, revision, data, by })),
    choose: (target, contribution, by) => {
      const what = contribution === undefined ? "choose none" : `choose ${contribution}`
      return changing(choose(wired, state, { by, target, what, change: picking(target, contribution) }))
    },
    order: (target, contributions, by) => {
      const what = `order ${contributions.join(",")}`
      return changing(choose(wired, state, { by, target, what, change: ordering(target, contributions) }))
    },
  }
}
