import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { historyChecks } from "@extension-foundation/host/testing";
import { pluginHistory } from "../src/db/history.ts";
import { closeDatabase, openDatabase } from "../src/db/orm.ts";

test("SQLite history scans starts and joins delayed finishes across stable pages", async () => {
  const directory = await mkdtemp(join(tmpdir(), "notes-history-pages-"));
  try {
    const check = historyChecks(async () => {
      const orm = await openDatabase(directory);
      return { history: pluginHistory(orm), dispose: () => closeDatabase(orm) };
    }).find(({ name }) => name.startsWith("activity pages"));
    if (check === undefined) throw new Error("missing activity-page contract check");
    await check.run();
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
