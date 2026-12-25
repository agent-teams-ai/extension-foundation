import { Graph, Option } from "effect"
import type { Arc, GraphEngine, Network } from "../application/ports/graph-engine.ts"

const build = <D>(nodes: readonly string[], arcs: readonly Arc<D>[]): Network<D> => {
  const indexes = new Map<string, Graph.NodeIndex>()
  const ids = new Map<Graph.NodeIndex, string>()
  const graph = Graph.directed<string, D>((mutable) => {
    for (const id of nodes) {
      const index = Graph.addNode(mutable, id)
      indexes.set(id, index)
      ids.set(index, id)
    }
    for (const arc of arcs) {
      const from = indexes.get(arc.from)
      const to = indexes.get(arc.to)
      if (from !== undefined && to !== undefined) {
        Graph.addEdge(mutable, from, to, arc.data)
      }
    }
  })
  return {
    reachable: (start) => {
      const index = indexes.get(start)
      return index === undefined
        ? []
        : [...Graph.values(Graph.bfs(graph, { start: [index] }))].filter((id) => id !== start)
    },
    path: (from, to) => {
      const source = indexes.get(from)
      const target = indexes.get(to)
      if (source === undefined || target === undefined) {
        return []
      }
      const found = Graph.dijkstra(graph, { source, target, cost: () => 1 })
      return Option.isSome(found) ? found.value.costs : []
    },
    components: () =>
      Graph.stronglyConnectedComponents(graph).map((component) => component.flatMap((index) => ids.get(index) ?? [])),
  }
}

export const effectGraph: GraphEngine = Object.freeze({ build })
