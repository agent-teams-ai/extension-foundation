import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { MikroORM } from "@mikro-orm/sqlite";
import { HistoryRow, Note, PluginRecord, Secret } from "./entities.ts";

/** The schema is brought up to date at every start, on an empty and on an existing file. */
export async function openDatabase(directory: string): Promise<MikroORM> {
  mkdirSync(directory, { recursive: true });
  const orm = await MikroORM.init({
    entities: [Note, PluginRecord, HistoryRow, Secret],
    dbName: join(directory, "notes.db"),
    // stdout carries replies only.
    logger: message => { process.stderr.write(message + "\n"); },
  });
  await orm.schema.update();
  return orm;
}
