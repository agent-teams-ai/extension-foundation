import { UniqueConstraintViolationException } from "@mikro-orm/core";
import type { MikroORM } from "@mikro-orm/sqlite";
import type { HistoryLine, PluginHistory } from "@extension-foundation/host";
import { createMemoryHistory } from "@extension-foundation/host/testing";
import { HistoryRow } from "./entities.ts";

/** The rows of an area in the order they came; the rules of a query and of pruning are the Host's own. */
export function pluginHistory(orm: MikroORM): PluginHistory {
  async function loaded(area: string) {
    const rows = await orm.em.fork().find(HistoryRow, { area }, { orderBy: { seq: "asc" } });
    const memory = createMemoryHistory();
    for (const row of rows) await memory.append(JSON.parse(row.line) as HistoryLine);
    return { memory, ids: rows.map(row => row.id) };
  }
  return {
    async append(line) {
      try {
        await orm.em.fork().insert(HistoryRow, { id: line.id, area: line.area, line: JSON.stringify(line) });
      } catch (error) {
        if (!(error instanceof UniqueConstraintViolationException)) throw error;
      }
    },
    async query(filter, limit) {
      return (await loaded(filter.area)).memory.query(filter, limit);
    },
    async prune(rule) {
      const { memory, ids } = await loaded(rule.area);
      await memory.prune(rule);
      const kept = new Set((await memory.query({ area: rule.area }, Number.MAX_SAFE_INTEGER)).map(line => line.id));
      // Only rows that were read: a line appended meanwhile stays.
      await orm.em.fork().nativeDelete(HistoryRow, { id: { $in: ids.filter(id => !kept.has(id)) } });
    },
  };
}
