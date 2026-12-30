import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { defineOperation } from "@extension-foundation/core";
import { openHost } from "@extension-foundation/host";
import { Type } from "typebox";
import { applicationCapabilities, applicationRights } from "../src/app.ts";
import { local } from "../src/commands.ts";
import { readDesk } from "../src/desk-call.ts";
import { notesIn } from "../src/db/notes.ts";
import { closeDatabase, openDatabase } from "../src/db/orm.ts";
import { pluginStorage } from "../src/db/plugin-storage.ts";
import { pluginFiles } from "../src/db/plugin-files.ts";
import { pluginHistory } from "../src/db/history.ts";
import { secretStore } from "../src/db/secrets.ts";

const archive = process.env["EF_TYPED_HANA_ARCHIVE"];
test("Notes calls installed Desk through the typed app path", async () => {
  assert.ok(archive, "EF_TYPED_HANA_ARCHIVE must name the packed Hana plugin");
  const sdk = "@hana/desk-contract";
  const { read }: typeof import("@hana/desk/contract") = await import(sdk);
  const directory = await mkdtemp(join(tmpdir(), "ef-typed-notes-"));
  const orm = await openDatabase(directory);
  const host = await openHost({ storage: pluginStorage(orm), files: pluginFiles(directory),
    capabilities: applicationCapabilities(notesIn(orm)), rights: applicationRights(local.id),
    history: pluginHistory(orm), secrets: secretStore(orm, directory) });
  try {
    const area = await host.area("notes");
    const preview = await area.preview(`file:${archive}`, local);
    assert.equal((await area.install(preview.preview, local)).status, "selected");
    const generatedAnswer: string = await area.callTyped(read, {}, local);
    assert.equal(generatedAnswer, "Desk ready");
    assert.equal(await readDesk(area, read), "Desk ready");
    const wrong = defineOperation("hana/desk/read", { input: Type.Object({}), output: Type.Number(), readOnly: true });
    await assert.rejects(area.callTyped(wrong, {}, local), (error: unknown) => {
      return typeof error === "object" && error !== null && "code" in error && error.code === "failed";
    });
    const desk = (await area.list()).find((plugin) => plugin.plugin === "hana/desk");
    assert.ok(desk);
    await area.disable("hana/desk", desk.revision, local);
    await assert.rejects(readDesk(area, read));
  } finally {
    await host.close();
    await closeDatabase(orm);
    await rm(directory, { recursive: true, force: true });
  }
});
