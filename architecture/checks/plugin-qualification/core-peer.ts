import assert from "node:assert/strict";

import { publishedPeerRanges } from "./peer-ranges.mjs";

export { publishedPackArguments, publishedPeerRanges } from "./peer-ranges.mjs";


/** A packed core may declare exactly one peer, an optional React range, for its `ui/react` entry. */
export function assertCorePeer(entry: object): void {
  const { peerDependencies, peerDependenciesMeta, optionalDependencies } = entry as Record<string, unknown>;
  assert.deepEqual(peerDependencies, { react: publishedPeerRanges.react }, "Core may declare only the React peer");
  assert.deepEqual(peerDependenciesMeta, { react: { optional: true } }, "The React peer of core must be optional");
  assert.equal(optionalDependencies, undefined, "Core must have no optional implementation dependency");
}

/** pnpm records the uninstalled optional peer of core on every package that depends on core. */
export const throughCore = { transitivePeerDependencies: ["react"] };
