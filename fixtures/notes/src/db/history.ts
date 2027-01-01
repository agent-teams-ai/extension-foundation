import { UniqueConstraintViolationException } from "@mikro-orm/core";
import type { MikroORM } from "@mikro-orm/sqlite";
import type { HistoryLine, PluginHistory } from "@extension-foundation/host";
import { createMemoryHistory } from "@extension-foundation/host/testing";
import { withDatabase } from "./orm.ts";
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
      return withDatabase(orm, async () => {
      try {
        await orm.em.fork().insert(HistoryRow, { id: line.id, area: line.area, line: JSON.stringify(line) });
      } catch (error) {
        if (!(error instanceof UniqueConstraintViolationException)) throw error;
      }

      });
    },
    async query(filter, limit) {
      return withDatabase(orm, async () => {
      return (await loaded(filter.area)).memory.query(filter, limit);

      });
    },
    async scan(filter, limit) {
      return withDatabase(orm, async () => {
      if (!Number.isInteger(limit) || limit < 1 || limit > 1000) throw new Error("invalid activity limit");
      // Read a bounded set of starts in their stable order. Decisions consume no scan budget.
      // JSON extraction keeps existing files readable without introducing another index or writer.
      const at = "json_extract(s.line, '$.at')";
      const activity = "json_extract(s.line, '$.activity')";
      const rows: unknown = await orm.em.fork().execute(`
        select s.line as started, (
          select f.line from history_row f
          where f.area = s.area and json_extract(f.line, '$.kind') = 'finished'
            and json_extract(f.line, '$.activity') = ${activity}
          order by json_extract(f.line, '$.at') desc, f.id desc limit 1
        ) as finished
        from history_row s
        where s.area = ? and json_extract(s.line, '$.kind') = 'started'
          and (? is null or ${at} < ?)
          and (? is null or ${at} < ? or (${at} = ? and ${activity} < ?))
        order by ${at} desc, ${activity} desc limit ?`, [
        filter.area, filter.before ?? null, filter.before ?? null,
        filter.cursor?.at ?? null, filter.cursor?.at ?? null, filter.cursor?.at ?? null,
        filter.cursor?.id ?? null, limit + 1,
      ]);
      if (!Array.isArray(rows)) throw new Error("invalid activity rows");
      const values: readonly unknown[] = rows;
      const memory = createMemoryHistory();
      for (const row of values) {
        if (typeof row !== "object" || row === null || !("started" in row) || typeof row.started !== "string") {
          throw new Error("invalid activity row");
        }
        await memory.append(JSON.parse(row.started) as HistoryLine);
        if ("finished" in row && typeof row.finished === "string") {
          await memory.append(JSON.parse(row.finished) as HistoryLine);
        }
      }
      return memory.scan(filter, limit);

      });
    },
    async prune(rule) {
      return withDatabase(orm, async () => {
      const { memory, ids } = await loaded(rule.area);
      await memory.prune(rule);
      const kept = new Set((await memory.query({ area: rule.area }, Number.MAX_SAFE_INTEGER)).map(line => line.id));
      // Only rows that were read: a line appended meanwhile stays.
      await orm.em.fork().nativeDelete(HistoryRow, { id: { $in: ids.filter(id => !kept.has(id)) } });

      });
    },
  };
}
