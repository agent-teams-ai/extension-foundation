import { publishedPeerRanges } from "./peer-ranges.mjs";

/** Peers only: dependencies keep their exact pins. */
function beforePacking(manifest) {
  if (manifest.peerDependencies === undefined) return manifest;
  const peers = Object.entries(manifest.peerDependencies)
    .map(([name, version]) => [name, Object.hasOwn(publishedPeerRanges, name) ? publishedPeerRanges[name] : version]);
  return { ...manifest, peerDependencies: Object.fromEntries(peers) };
}

export const hooks = { beforePacking };
