import type { PackageContents } from "@extension-foundation/core"

export type Contents = PackageContents
export type Unpacked = PackageContents["files"]
/** SHA-256 of bytes or UTF-8 text, as lowercase hex. Supplied by the Node adapter. */
export type Sha256 = (data: Uint8Array | string) => string
