import type { Area as CommandArea, Host as CommandHost } from "./features/commands/contracts/host.ts"
import type { ConnectionDisplayPolicy } from "./features/connections/index.ts"
export type { ConnectionDisplayPolicy } from "./features/connections/index.ts"

/** The application-facing Host attaches connection-owned delivery policy at the root. */
export type Area = CommandArea<ConnectionDisplayPolicy>
export type Host = CommandHost<ConnectionDisplayPolicy>
