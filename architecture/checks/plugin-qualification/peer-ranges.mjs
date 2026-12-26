import { fileURLToPath } from "node:url";

/**
 * Ranges a published package declares for these peers. In the workspace a peer keeps the exact catalog version,
 * because the dependency policy pins every catalog entry; a packing hook writes the range into the archive.
 * An application brings its own React, so an exact peer would force one version onto it.
 */
export const publishedPeerRanges = Object.freeze({ react: ">=19.0.0 <20", "react-dom": ">=19.0.0 <20" });

/** `pnpm pack` arguments that run the hook. The workspace ignores pnpmfiles, so only packing turns this one on. */
export const publishedPackArguments = Object.freeze(["--config.ignore-pnpmfile=false",
  `--config.pnpmfile=${fileURLToPath(new URL("./publish-peers.pnpmfile.mjs", import.meta.url))}`]);
