import { UniqueConstraintViolationException } from "@mikro-orm/core";
import type { MikroORM } from "@mikro-orm/sqlite";
import type { Json } from "@extension-foundation/core";
import type { PluginStorage, StoredRecord } from "@extension-foundation/host";
import { PluginRecord } from "./entities.ts";

const stored = ({ key, revision, value }: PluginRecord): StoredRecord =>
  ({ key, revision, value: JSON.parse(value) as Json });

/**
 * Every write is one conditional statement, never a read followed by a write, and
 * every call uses its own entity manager, so no call sees a stale revision.
 */
export function pluginStorage(orm: MikroORM): PluginStorage {
  return {
    async read(kind, key) {
      const row = await orm.em.fork().findOne(PluginRecord, { kind, key });
      return row === null ? undefined : stored(row);
    },
    async list(kind, { from, to }) {
      const rows = await orm.em.fork().find(PluginRecord, { kind, key: { $gte: from, $lt: to } },
        { orderBy: { key: "asc" } });
      return rows.map(stored);
    },
    async save({ kind, key, value, expected }) {
      const text = JSON.stringify(value);
      if (expected !== "absent") {
        const revision = expected + 1;
        const changed = await orm.em.fork().nativeUpdate(PluginRecord, { kind, key, revision: expected },
          { revision, value: text });
        return changed === 1 ? { saved: true, revision } : { saved: false };
      }
      try {
        await orm.em.fork().insert(PluginRecord, { kind, key, revision: 1, value: text });
        return { saved: true, revision: 1 };
      } catch (error) {
        if (error instanceof UniqueConstraintViolationException) return { saved: false };
        throw error;
      }
    },
    async remove(kind, key, expected) {
      return await orm.em.fork().nativeDelete(PluginRecord, { kind, key, revision: expected }) === 1;
    },
  };
}
