import { canonicalJson } from "@extension-foundation/core"
import type { Json } from "@extension-foundation/core"
import type { HistoryLine, PluginHistory } from "../contracts/history.ts"

export interface HistoryCheck {
  readonly name: string
  readonly run: () => Promise<void>
}

const same = (actual: Json, expected: Json): void => {
  const [left, right] = [canonicalJson(actual), canonicalJson(expected)]
  if (left !== right) {
    throw new Error(`history check: expected ${right}, got ${left}`)
  }
}

const by = { kind: "person", id: "ann" } as const
const card = { type: "app/card", id: ["a", "b/c"] }
const started = (id: string, at: number, plugin: string): HistoryLine => ({
  kind: "started", id, area: "team", at, activity: `activity-${id}`, root: "root", subject: by,
  caller: { plugin, version: "1.0.0", contribution: `${plugin}/tab` }, target: "app/cards.add", effect: "change",
  objects: [],
})
const finished = (id: string, at: number, of: string, plugin: string): HistoryLine =>
  ({ kind: "finished", id, area: "team", at, activity: `activity-${of}`, plugin, result: "done", objects: [card] })
const decision = (id: string, at: number, plugin: string): HistoryLine =>
  ({ kind: "decision", id, area: "team", at, plugin, by, what: "allow", objects: [] })

const add = async (history: PluginHistory, ...lines: readonly HistoryLine[]) => {
  for (const line of lines) {
    await history.append(line)
  }
}
const ids = async (history: PluginHistory, filter: Partial<Parameters<PluginHistory["query"]>[0]> = {}) =>
  (await history.query({ area: "team", ...filter }, 100)).map((line) => line.id)
const rule = { area: "team", before: 0, keep: 100, installed: ["acme/a"] }

const onceAndNewestFirst = async (history: PluginHistory) => {
  await add(history, started("1", 1, "acme/a"), decision("2", 2, "acme/a"), started("1", 1, "acme/a"))
  same(await ids(history), ["2", "1"])
  same((await history.query({ area: "team" }, 1)).map((line) => line.id), ["2"])
  same((await history.query({ area: "other" }, 1)).length, 0)
}

const wholeActivities = async (history: PluginHistory) => {
  await add(history, started("1", 1, "acme/a"), started("2", 2, "bob/b"), finished("3", 5, "1", "acme/a"))
  same(await ids(history, { plugin: "acme/a" }), ["3", "1"])
  same(await ids(history, { object: card }), ["3", "1"])
  same(await ids(history, { object: { type: "app/card", id: ["a/b", "c"] } }), [])
  same(await ids(history, { before: 2 }), ["3", "1"])
}

const activityLimits = async (history: PluginHistory) => {
  await add(history, started("1", 1, "acme/a"), finished("2", 1, "1", "acme/a"), started("3", 2, "acme/a"))
  await add(history, finished("4", 20, "3", "acme/a"), started("5", 21, "acme/a"), started("6", 3, "bob/b"))
  await add(history, decision("7", 1, "acme/a"))
  await history.prune({ ...rule, decisions: false, before: 10 })
  same(await ids(history), ["5", "4", "3", "7"])
  await history.prune({ ...rule, decisions: false, keep: 2 })
  same(await ids(history), ["5", "4", "7"])
}

const decisionLimits = async (history: PluginHistory) => {
  await add(history, decision("1", 4, "acme/a"), decision("2", 2, "bob/gone"), decision("3", 20, "carol/new"))
  await add(history, decision("4", 3, "carol/new"), started("5", 1, "acme/a"))
  await history.prune({ ...rule, decisions: true, before: 10 })
  same(await ids(history), ["3", "1", "4", "5"])
  await history.prune({ ...rule, decisions: true, keep: 0 })
  same(await ids(history), ["5"])
}

/** What every `PluginHistory` must do; each check gets an empty one. Run them with any test runner. */
export function historyChecks(
  create: () => Promise<{ history: PluginHistory; dispose: () => Promise<void> }>,
): readonly HistoryCheck[] {
  const checks = Object.entries({
    "a line appended twice is one line and the newest come first": onceAndNewestFirst,
    "a query selects whole activities": wholeActivities,
    "activities are pruned by age and by number for each plugin": activityLimits,
    "decisions of an installed plugin have no age": decisionLimits,
  })
  return checks.map(([name, check]) => ({
    name,
    run: async () => {
      const { history, dispose } = await create()
      try {
        await check(history)
      } finally {
        await dispose()
      }
    },
  }))
}
