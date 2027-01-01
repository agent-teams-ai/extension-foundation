import assert from "node:assert/strict";
import { test } from "node:test";
import { closeDatabase, openDatabase, withDatabase } from "../src/db/orm.ts";
import { PluginRecord } from "../src/db/entities.ts";
import { pluginStorage } from "../src/db/plugin-storage.ts";
import { conversation, installOnce, request, withData } from "./process.ts";

installOnce();

test("the installed process excludes a second live writer and kernel death permits recovery", () => withData(async data => {
  const live = conversation(data);
  try {
    assert.equal((await live.send(request("note.list"))).ok, true);
    await assert.rejects(openDatabase(data), error => error instanceof Error && /database is locked/u.test(error.message));
  } finally {
    await live.kill();
  }
  const recovered = await openDatabase(data);
  try {
    const slots = pluginStorage(recovered).installationSlots;
    const owner = await slots.claim();
    const vacant = await slots.observe("work/plugin/", owner, { vacant: true });
    assert.equal((await slots.compare({ key: vacant.key, condition: vacant.condition, owner, value: { selected: "fresh" } })).saved, true);
  } finally {
    await closeDatabase(recovered);
  }
}));

test("restart fences the previous adapter, including a delayed empty-slot create", () => withData(async data => {
  const first = await openDatabase(data);
  const stale = pluginStorage(first);
  const oldOwner = await stale.installationSlots.claim();
  const vacant = await stale.installationSlots.observe("work/plugin/", oldOwner, { vacant: true });
  await closeDatabase(first);
  const second = await openDatabase(data);
  try {
    const fresh = pluginStorage(second);
    const owner = await fresh.installationSlots.claim();
    assert.notEqual(owner, oldOwner);
    const loseFenceReply = async () => {
      await fresh.installationSlots.observe(vacant.key, owner, null);
      throw new Error("lost fence reply");
    };
    await assert.rejects(loseFenceReply(), /lost fence reply/u);
    const recovered = await fresh.installationSlots.observe(vacant.key, owner, null);
    assert.notEqual(recovered.condition, vacant.condition);
    assert.equal((await fresh.installationSlots.compare({ key: vacant.key, condition: vacant.condition, owner, value: "old condition" })).saved, false);
    assert.equal((await fresh.installationSlots.compare({ key: vacant.key, condition: recovered.condition, owner, value: { selected: "new", receipt: "T" } })).saved, true);
    await assert.rejects(stale.installationSlots.compare({ key: vacant.key, condition: vacant.condition, owner: oldOwner, value: "stale" }), /database writer is not open/u);
    await assert.rejects(stale.installationSlots.observe("not-created/", oldOwner, null), /database writer is not open/u);
    assert.equal(await fresh.read("installation", "not-created/"), undefined);
    assert.deepEqual((await fresh.read("installation", vacant.key))?.value, { selected: "new", receipt: "T" });
  } finally {
    await closeDatabase(second);
  }
}));


test("close retains the exclusive profile until admitted ORM work actually completes", () => withData(async data => {
  const orm = await openDatabase(data);
  const old = pluginStorage(orm);
  const entered = Promise.withResolvers<void>();
  const proceed = Promise.withResolvers<void>();
  const pending = withDatabase(orm, async () => {
    entered.resolve();
    await proceed.promise;
    await orm.em.fork().insert(PluginRecord, { kind: "state", key: "held/", revision: 1, value: '"written"', condition: "held", writer: "test", deleted: false });
  });
  await entered.promise;
  const closing = closeDatabase(orm);
  try {
    await assert.rejects(openDatabase(data), error => error instanceof Error && /database is locked/u.test(error.message));
    await assert.rejects(old.read("state", "held/"), /database writer is not open/u);
  } catch (error) {
    proceed.resolve();
    await pending;
    await closing;
    throw error;
  }
  proceed.resolve();
  await pending;
  await closing;
  const next = await openDatabase(data);
  try {
    assert.equal((await pluginStorage(next).read("state", "held/"))?.value, "written");
  } finally {
    await closeDatabase(next);
  }
}));


test("two storage factories on one ORM cannot acquire two Host sessions", () => withData(async data => {
  const orm = await openDatabase(data);
  const first = pluginStorage(orm);
  const second = pluginStorage(orm);
  try {
    const owner = await first.installationSlots.claim();
    await assert.rejects(first.installationSlots.claim(), /writer already open/u);
    await assert.rejects(second.installationSlots.claim(), /writer already open/u);
    assert.equal((await second.installationSlots.session()).owner, owner);
    assert.equal((await first.installationSlots.session()).owner, owner);
  } finally {
    await closeDatabase(orm);
  }
}));
