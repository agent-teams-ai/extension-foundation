import type { Area as CommandArea, Host as CommandHost } from "./features/commands/contracts/host.ts"
import type { ConnectionDisplayPolicy as Policy } from "./features/connections/contracts/connections.ts"
import type { AssetDelivery } from "./features/connections/index.ts"

export type ConnectionDisplayPolicy = Policy<AssetDelivery>

/** The application-facing Host attaches connection-owned delivery policy at the root. */
export type Area = CommandArea<ConnectionDisplayPolicy>
export type Host = CommandHost<ConnectionDisplayPolicy>
