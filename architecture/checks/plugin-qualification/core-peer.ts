import assert from "node:assert/strict";

/** The catalog version of React. The intended range needs a dependency policy that allows ranges. */
const reactPeer = "19.3.1";

/** Core may declare exactly one peer, an optional React, for its `ui/react` entry. */
export function assertCorePeer(entry: object): void {
  const { peerDependencies, peerDependenciesMeta, optionalDependencies } = entry as Record<string, unknown>;
  assert.deepEqual(peerDependencies, { react: reactPeer }, "Core may declare only the React peer");
  assert.deepEqual(peerDependenciesMeta, { react: { optional: true } }, "The React peer of core must be optional");
  assert.equal(optionalDependencies, undefined, "Core must have no optional implementation dependency");
}

/** pnpm records the uninstalled optional peer of core on every package that depends on core. */
export const throughCore = { transitivePeerDependencies: ["react"] };
