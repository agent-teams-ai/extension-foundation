import type { Live } from "./contracts.ts"

/** Consumer-owned port. Only the transport projection writes; presentation receives live. */
export interface Projection<T> { readonly live: Live<T>; readonly set: (value: unknown) => void; readonly close: () => void }
export interface Projections { readonly create: <T>(name: string, initial?: T) => Projection<T> }
