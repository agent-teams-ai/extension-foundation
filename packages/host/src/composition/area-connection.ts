import type { Effect } from "effect"
import { testOpeningObserver } from "./testing-opening.ts"
import type { Area } from "../features/commands/contracts/host.ts"
import type { Connections } from "../features/connections/contracts/connections.ts"
import type { AssetDelivery, ConnectionDisplayPolicy } from "../features/connections/index.ts"

/** Authentication belongs to the application; only this method attaches its subject to the page. */
export const areaConnection = (options: {
  readonly run: <A, E>(work: Effect.Effect<A, E>) => Promise<A>
  readonly connections: Connections<AssetDelivery>
  readonly area: string
}): Pick<Area<ConnectionDisplayPolicy>, "connect"> => ({
  connect: (by, send, display) => options.run(options.connections.open(options.area, by, send, display, testOpeningObserver(display))),
})
