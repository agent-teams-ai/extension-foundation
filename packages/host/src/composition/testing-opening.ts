import type { OpeningOwner } from "../features/connections/contracts/connections.ts"
import type { ConnectionDisplayPolicy } from "../features/connections/index.ts"

// TEST-only bridge: the value is consumed in the trusted Node composition, never page wire.
const openingOwner = Symbol("test-opening-owner")
type Display = ConnectionDisplayPolicy & { readonly [openingOwner]?: (owner: OpeningOwner) => void }

/** Attach a trusted TEST observer to an app-owned display. Not a plugin or renderer API. */
export const withTestOpening = (display: ConnectionDisplayPolicy, observe: (owner: OpeningOwner) => void): ConnectionDisplayPolicy => {
  if (typeof observe !== "function") {throw new TypeError("invalid test opening observer")}
  return Object.freeze(Object.defineProperty({ ...display }, openingOwner, { value: observe, enumerable: false }))
}
export const testOpeningObserver = (display: ConnectionDisplayPolicy | undefined): ((owner: OpeningOwner) => void) | undefined =>
  display === undefined ? undefined : (display as Display)[openingOwner]
export type { OpeningOwner }
