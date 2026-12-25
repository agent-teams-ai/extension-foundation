import type { Manifest } from "@extension-foundation/core"
import { Effect } from "effect"
import { answer, causes, compare, compareLinks } from "../../domain/answers.ts"
import type { Limited } from "../../domain/answers.ts"
import { linksOf } from "../../domain/links.ts"
import type { Link, Links, Picked } from "../../domain/links.ts"
import type { GraphEngine } from "../ports/graph-engine.ts"

const pluginNode = (plugin: string): string => `plugin:${plugin}`
const pluginId = (node: string): string => node.slice(node.indexOf(":") + 1)

const groupBy = <T>(values: readonly T[], keys: (value: T) => readonly string[]): ReadonlyMap<string, T[]> => {
  const groups = new Map<string, T[]>()
  for (const value of values) {
    for (const key of keys(value)) {
      const group = groups.get(key)
      if (group === undefined) {
        groups.set(key, [value])
      } else {
        group.push(value)
      }
    }
  }
  return groups
}

/** Who stops without a plugin and which plugins require each other. */
const requirementQueries = (engine: GraphEngine, nodes: readonly string[], { requirements }: Links) => {
  const sorted = requirements.toSorted(compareLinks)
  const dependents = engine.build(
    nodes,
    sorted.map(({ from, to }) => ({ from: to, to: from, data: undefined })),
  )
  const outgoing = groupBy(sorted, ({ from }) => [from])
  const required = new Map([...outgoing].map(([from, arcs]) => [from, arcs.map(({ to }) => to)]))
  const selfRequired = new Set(sorted.filter(({ from, to }) => from === to).map(({ from }) => from))
  return {
    impact: (plugin: string) => {
      const removed = pluginNode(plugin)
      const stopped = causes(removed, dependents.reachable(removed), required)
      const items = [...stopped].map(([node, cause]) => ({ plugin: pluginId(node), because: pluginId(cause) }))
      return answer(items.toSorted((left, right) => compare(left.plugin, right.plugin)))
    },
    cycles: (): Limited<readonly string[]> => {
      const cycles = dependents
        .components()
        .filter((members) => members.length > 1 || members.some((member) => selfRequired.has(member)))
        .map((members) => members.map(pluginId).toSorted(compare))
      return answer(cycles.toSorted((left, right) => compare(left.at(0) ?? "", right.at(0) ?? "")))
    },
  }
}

const relationsOf = (engine: GraphEngine, found: Links) => {
  const nodes = found.nodes.map(({ id }) => id)
  const links = found.links.toSorted(compareLinks)
  const direct = groupBy(links, ({ from, to }) => (from === to ? [from] : [from, to]))
  const all = engine.build<Link>(
    nodes,
    links.map((link) => ({ from: link.from, to: link.to, data: link })),
  )
  const calls = engine.build(
    nodes,
    found.calls.toSorted(compareLinks).map(({ from, to }) => ({ from, to, data: undefined })),
  )
  return Object.freeze({
    ...requirementQueries(engine, nodes, found),
    explain: (id: string) => answer(direct.get(id) ?? []),
    path: (from: string, to: string) => answer(all.path(from, to)),
    reach: (plugin: string) =>
      answer(
        calls
          .reachable(pluginNode(plugin))
          .filter((id) => id.startsWith("capability:") || id.startsWith("operation:"))
          .toSorted(compare),
      ),
  })
}

export const buildRelations = (
  engine: GraphEngine,
  active: readonly { readonly manifest: Manifest }[],
  choices: { readonly picked: Picked },
) =>
  Effect.sync(() => {
    // By plugin id, so that the order of the input cannot show in an answer.
    const manifests = active.map(({ manifest }) => manifest).toSorted((left, right) => compare(left.id, right.id))
    return relationsOf(engine, linksOf(manifests, choices.picked))
  })
