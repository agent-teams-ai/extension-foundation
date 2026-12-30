import { randomUUID } from "node:crypto";
import { mkdirSync, realpathSync } from "node:fs";
import { join } from "node:path";
import { MikroORM } from "@mikro-orm/sqlite";
import { HistoryRow, Note, PluginRecord, ResourceFile, ResourcePackage, Secret } from "./entities.ts";

interface Profile { readonly guard: MikroORM; readonly owner: string; readonly pending: Set<Promise<unknown>>; claimed: boolean; closing: boolean; closed?: Promise<void> }
const profiles = new WeakMap<MikroORM, Profile>();
const logger = (message: string): void => { process.stderr.write(message + "\n"); };

/** Refuses a stale adapter even if its ORM could otherwise reconnect after close. */
export function databaseOwner(orm: MikroORM): string {
  const profile = profiles.get(orm);
  if (profile === undefined || profile.closing) throw new Error("database writer is not open");
  return profile.owner;
}

/** The acquired database profile admits exactly one Host, even across adapter factories. */
export function claimDatabase(orm: MikroORM): string {
  const owner = databaseOwner(orm);
  const profile = profiles.get(orm)!;
  if (profile.claimed) throw new Error("installation writer already open");
  profile.claimed = true;
  return owner;
}

export function databaseSession(orm: MikroORM): { readonly owner: string; readonly exclusive: true } {
  const owner = databaseOwner(orm);
  if (!profiles.get(orm)!.claimed) throw new Error("installation writer not claimed");
  return { owner, exclusive: true };
}

/** One canonical directory, one live writer. The same SQLite driver's native connection holds the lock. */
export async function openDatabase(directory: string): Promise<MikroORM> {
  mkdirSync(directory, { recursive: true });
  const canonical = realpathSync(directory);
  const guard = await MikroORM.init({ entities: [PluginRecord], dbName: join(canonical, "notes-writer.db"), logger });
  try {
    const client = await guard.em.getConnection().getNativeClient();
    client.pragma("busy_timeout = 0");
    client.exec("BEGIN EXCLUSIVE");
    const orm = await MikroORM.init({
      entities: [Note, PluginRecord, HistoryRow, Secret, ResourcePackage, ResourceFile], dbName: join(canonical, "notes.db"), logger,
    });
    try {
      await orm.schema.update();
      profiles.set(orm, { guard, owner: randomUUID(), pending: new Set(), claimed: false, closing: false });
      return orm;
    } catch (error) {
      await orm.close();
      throw error;
    }
  } catch (error) {
    await guard.close();
    throw error;
  }
}

/** Admission and actual I/O completion belong to the already acquired database profile. */
export function withDatabase<A>(orm: MikroORM, work: () => Promise<A>): Promise<A> {
  databaseOwner(orm);
  const profile = profiles.get(orm)!;
  const pending = Promise.resolve().then(work);
  profile.pending.add(pending);
  void pending.then(() => profile.pending.delete(pending), () => profile.pending.delete(pending));
  return pending;
}

/** A caller's timeout never releases the guard. Only actual adapter completion and ORM close do. */
export function closeDatabase(orm: MikroORM): Promise<void> {
  const profile = profiles.get(orm);
  if (profile === undefined) return Promise.resolve();
  if (profile.closed !== undefined) return profile.closed;
  profile.closing = true;
  profile.closed = (async () => {
    await Promise.allSettled([...profile.pending]);
    await orm.close();
    await profile.guard.close();
    profiles.delete(orm);
  })();
  return profile.closed;
}
