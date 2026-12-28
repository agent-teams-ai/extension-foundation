import type { Selection, TechnicalSelection } from "../../../src/features/commands/application/ports/records.ts"
declare const business: Selection
declare const technical: TechnicalSelection
// @ts-expect-error business selection has no unadmitted reserve
void business.reserve
// @ts-expect-error business selection has no unadmitted completion
void business.complete
// @ts-expect-error technical rejection cannot commit a business head
void technical.completeAdmitted

import type { StateSets } from "../../../src/features/commands/application/ports/updates.ts"
declare const cleanup: StateSets
// @ts-expect-error production maintenance cannot blanket-clean ordinary namespaces
void cleanup.keepOnly
