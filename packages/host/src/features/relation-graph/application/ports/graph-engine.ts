export interface Arc<D> {
  readonly from: string
  readonly to: string
  readonly data: D
}
/** A directed graph. An unknown node id gives an empty answer. */
export interface Network<D> {
  /** Every node reached from `start`, nearest first, without `start`. */
  readonly reachable: (start: string) => readonly string[]
  /** The arcs of one shortest path; among equal paths, arcs listed earlier win. */
  readonly path: (from: string, to: string) => readonly D[]
  readonly components: () => readonly (readonly string[])[]
}
export interface GraphEngine {
  /** Every arc connects two of the listed nodes. */
  readonly build: <D>(nodes: readonly string[], arcs: readonly Arc<D>[]) => Network<D>
}
