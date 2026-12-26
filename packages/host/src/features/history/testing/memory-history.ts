import type { HistoryLine, PluginHistory } from "../contracts/history.ts"

type Filter = Parameters<PluginHistory["query"]>[0]
type Rule = Parameters<PluginHistory["prune"]>[0]

const pluginOf = (line: HistoryLine): string | undefined =>
  line.kind === "started" ? line.caller?.plugin : line.plugin

// The lines of one activity are selected together; a decision stands alone.
const groupOf = (line: HistoryLine): string => (line.kind === "decision" ? `d\n${line.id}` : `a\n${line.activity}`)

const groups = (lines: readonly HistoryLine[]): readonly (readonly HistoryLine[])[] => {
  const found = new Map<string, HistoryLine[]>()
  for (const line of lines) {
    const group = found.get(groupOf(line))
    if (group === undefined) {
      found.set(groupOf(line), [line])
    } else {
      group.push(line)
    }
  }
  return [...found.values()]
}

const matches = (group: readonly HistoryLine[], { area, plugin, object, before }: Filter): boolean => {
  const first = group.find((line) => line.kind !== "finished") ?? group.at(0)
  return first !== undefined && first.area === area
    && (before === undefined || first.at < before)
    && (plugin === undefined || group.some((line) => pluginOf(line) === plugin))
    && (object === undefined || group.some((line) => line.objects.some((found) =>
      found.type === object.type && JSON.stringify(found.id) === JSON.stringify(object.id))))
}

// Newest first; of two lines of one moment, the one appended later is newer.
const newestFirst = (lines: readonly HistoryLine[]): readonly HistoryLine[] =>
  lines.toReversed().toSorted((left, right) => right.at - left.at)

const expired = (lines: readonly HistoryLine[], rule: Rule): ReadonlySet<HistoryLine> => {
  const gone = new Set<HistoryLine>()
  const mine = lines.filter((line) => line.area === rule.area && (line.kind === "decision") === rule.decisions)
  if (!rule.decisions) {
    for (const group of groups(mine)) {
      if (group.every((line) => line.at < rule.before)) {
        group.forEach((line) => gone.add(line))
      }
    }
  }
  for (const plugin of new Set(mine.map(pluginOf))) {
    const own = newestFirst(mine.filter((line) => pluginOf(line) === plugin && !gone.has(line)))
    const left = rule.decisions && !rule.installed.includes(plugin ?? "") && (own.at(0)?.at ?? 0) < rule.before
    own.slice(left ? 0 : rule.keep).forEach((line) => gone.add(line))
  }
  return gone
}

/** The history of an application in memory; keeps nothing across restarts. */
export function createMemoryHistory(): PluginHistory {
  let lines: readonly HistoryLine[] = []
  const ids = new Set<string>()
  return Object.freeze({
    append: async (line) => {
      if (!ids.has(line.id)) {
        ids.add(line.id)
        lines = [...lines, structuredClone(line)]
      }
    },
    query: async (filter, limit) => {
      const selected = new Set(groups(lines).filter((group) => matches(group, filter)).flat())
      return structuredClone(newestFirst(lines.filter((line) => selected.has(line))).slice(0, limit))
    },
    prune: async (rule) => {
      const gone = expired(lines, rule)
      lines = lines.filter((line) => !gone.has(line))
    },
  } satisfies PluginHistory)
}
