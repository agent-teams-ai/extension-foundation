import { Effect } from "effect"
import type { AreaState } from "./area-state.ts"
import type { Report, Running } from "../ports/runtime.ts"

/** Stops the plugin and forgets it. Also used when the Host closes. */
export const stopOne = <Ports>(running: Running<Ports>, state: AreaState, plugin: string): Effect.Effect<Report> =>
  Effect.tap(running.stop({ area: state.area, plugin }), () =>
    Effect.sync(() => {
      state.running.delete(plugin)
    }),
  )
