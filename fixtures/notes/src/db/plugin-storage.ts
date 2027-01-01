import { randomUUID } from "node:crypto";
import { UniqueConstraintViolationException } from "@mikro-orm/core";
import type { MikroORM } from "@mikro-orm/sqlite";
import type { Json } from "@extension-foundation/core";
import type { PluginStorage, StoredRecord } from "@extension-foundation/host";
import { claimDatabase, databaseOwner, databaseSession, withDatabase } from "./orm.ts";
import { PluginRecord } from "./entities.ts";

const stored = ({ key, revision, value }: PluginRecord): StoredRecord => ({ key, revision, value: JSON.parse(value) as Json });
const revisionOf = async (orm: MikroORM, kind: string, key: string, revision: number) =>
  orm.em.fork().findOne(PluginRecord, { kind, key, revision });

/** Each mutation is an ORM conditional statement. Profile close drains its submitted I/O before releasing exclusivity. */
export function pluginStorage(orm: MikroORM): PluginStorage {
  const incarnation = databaseOwner(orm);
  const run = async <A>(work: () => Promise<A>): Promise<A> => {
    if (databaseOwner(orm) !== incarnation) throw new Error("database writer fenced");
    return withDatabase(orm, work);
  };
  const slots: PluginStorage["installationSlots"] = {
    session: () => run(async () => databaseSession(orm)),
    claim: () => run(async () => claimDatabase(orm)),
    release: async () => {}, // closeDatabase owns the already acquired profile lock.
    observe: (key, owner, vacant) => run(async () => {
      if (owner !== incarnation) throw new Error("installation writer fenced");
      try {
        await orm.em.fork().insert(PluginRecord, {
          kind: "installation", key, revision: 0, value: JSON.stringify(vacant), condition: randomUUID(), writer: owner, deleted: false,
        });
      } catch (error) {
        if (!(error instanceof UniqueConstraintViolationException)) throw error;
      }
      const current = await orm.em.fork().findOneOrFail(PluginRecord, { kind: "installation", key, deleted: false });
      if (current.writer !== owner) {
        const condition = randomUUID();
        const changed = await orm.em.fork().nativeUpdate(PluginRecord,
          { kind: "installation", key, condition: current.condition, writer: current.writer, deleted: false },
          { writer: owner, condition });
        if (changed !== 1) throw new Error("installation slot changed");
        return { ...stored(current), condition };
      }
      return { ...stored(current), condition: current.condition };
    }),
    compare: ({ key, owner, condition, value }) => run(async () => {
      if (owner !== incarnation) return { saved: false };
      const current = await orm.em.fork().findOne(PluginRecord, { kind: "installation", key, condition, writer: owner, deleted: false });
      if (current === null) return { saved: false };
      const token = randomUUID();
      const revision = current.revision + 1;
      const changed = await orm.em.fork().nativeUpdate(PluginRecord,
        { kind: "installation", key, condition, writer: owner, deleted: false },
        { revision, condition: token, value: JSON.stringify(value) });
      return changed === 1 ? { saved: true, revision, condition: token } : { saved: false };
    }),
  };
  return {
    installationSlots: slots,
    read: (kind, key) => run(async () => {
      const found = await orm.em.fork().findOne(PluginRecord, { kind, key, deleted: false });
      return found === null ? undefined : stored(found);
    }),
    list: (kind, { from, to }) => run(async () =>
      (await orm.em.fork().find(PluginRecord, { kind, key: { $gte: from, $lt: to }, deleted: false }, { orderBy: { key: "asc" } })).map(stored)),
    save: ({ kind, key, value, expected }) => run(async () => {
      const text = JSON.stringify(value);
      const condition = randomUUID();
      if (expected === "absent") {
        try {
          await orm.em.fork().insert(PluginRecord, { kind, key, revision: 1, value: text, condition, writer: incarnation, deleted: false });
          return { saved: true, revision: 1 };
        } catch (error) {
          if (!(error instanceof UniqueConstraintViolationException)) throw error;
        }
        const tombstone = await orm.em.fork().findOne(PluginRecord, { kind, key, deleted: true });
        if (tombstone === null) return { saved: false };
        const revision = tombstone.revision + 1;
        const changed = await orm.em.fork().nativeUpdate(PluginRecord, { kind, key, revision: tombstone.revision, deleted: true },
          { revision, value: text, condition, writer: incarnation, deleted: false });
        return changed === 1 ? { saved: true, revision } : { saved: false };
      }
      const changed = await orm.em.fork().nativeUpdate(PluginRecord, { kind, key, revision: expected, deleted: false },
        { revision: expected + 1, value: text, condition });
      return changed === 1 ? { saved: true, revision: expected + 1 } : { saved: false };
    }),
    remove: (kind, key, expected) => run(async () => {
      // Inspecting a revision alone never authorizes a later unrelated incarnation.
      const current = await revisionOf(orm, kind, key, expected);
      if (current === null || current.deleted) return false;
      return await orm.em.fork().nativeUpdate(PluginRecord, { kind, key, revision: expected, deleted: false },
        { revision: expected + 1, value: "null", deleted: true, condition: randomUUID() }) === 1;
    }),
  };
}
