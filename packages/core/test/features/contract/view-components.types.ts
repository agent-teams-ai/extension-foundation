import type { ViewEntry } from "../../../src/features/contract/index.ts"
import type { ComponentDescription } from "../../../src/features/ui-react/index.ts"

declare const chart: ComponentDescription
const view: ViewEntry<{}> = { load: async () => ({ default: () => null }), components: [chart] }
// @ts-expect-error author metadata lists component definitions rather than wire names
const wireNames: ViewEntry<{}> = { load: async () => ({ default: () => null }), components: ["acme/chart"] }
void [view, wireNames]
