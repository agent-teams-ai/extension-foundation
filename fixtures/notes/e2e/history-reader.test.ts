import assert from "node:assert/strict";
import test from "node:test";
import type { ActivityPage } from "@extension-foundation/host";
import { historyReader, type HistoryView } from "../desktop/history-reader.ts";

const normal: ActivityPage = { partial: false, activities: [{ started: { kind: "started", id: "start", area: "notes", at: 1, activity: "call", root: "root", subject: { kind: "person", id: "local" }, target: "app/issues.create", effect: "send", objects: [] }, result: "done", objects: [] }] };
test("a precise denied read clears prior protected rows and a fresh successful read still renders normally", async () => {
  let denied = false;
  let view: HistoryView | undefined;
  const reader = historyReader(async () => { if (denied) throw Object.assign(new Error("not allowed"), { code: "not-allowed" }); return normal; }, value => { view = value; });
  await reader.load(false);
  assert.equal(view?.page?.activities[0]?.started.target, "app/issues.create");
  denied = true; await reader.load(false);
  assert.equal(view?.page, undefined); assert.equal(view?.error, true);
  denied = false; await reader.load(false);
  assert.equal(view?.page, normal); assert.equal(view?.error, false);
  reader.close();
});
test("late history success cannot overwrite a newer refusal or a closed connection's page", async () => {
  const old = Promise.withResolvers<ActivityPage>();
  const late = Promise.withResolvers<ActivityPage>();
  let calls = 0;
  const views: HistoryView[] = [];
  const reader = historyReader(() => ++calls === 1 ? old.promise : calls === 2 ? Promise.reject(new Error("not-allowed")) : late.promise, value => views.push(value));
  const first = reader.load(false); await reader.load(false);
  old.resolve(normal); await first;
  assert.equal(views.at(-1)?.page, undefined); assert.equal(views.at(-1)?.error, true);
  const pending = reader.load(false); reader.close(); const count = views.length;
  late.resolve(normal); await pending;
  assert.equal(views.length, count);
});
