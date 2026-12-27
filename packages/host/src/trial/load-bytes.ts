import { Buffer } from "node:buffer"

/** The trial's native evaluation edge: captured verified bytes, never a path or dependency resolver. */
export const loadBuiltBytes = (bytes: Uint8Array, identity: string): Promise<unknown> =>
  import(`data:text/javascript;base64,${Buffer.from(bytes).toString("base64")}#${identity}`)
