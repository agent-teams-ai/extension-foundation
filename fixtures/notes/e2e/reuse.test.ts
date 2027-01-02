import assert from "node:assert/strict";
import { test } from "node:test";
import { closeDatabase, openDatabase } from "../src/db/orm.ts";
import { pluginStorage } from "../src/db/plugin-storage.ts";
import { grants } from "./grants.ts";
import { conversation, installation, installOnce, request, result, withData } from "./process.ts";
import { reviewedInstall, reviewedRemoval, sendReviewed } from "./reviewed.ts";

installOnce();
const ids = ["acme/projects", "bob/history", "carol/rules"];
const archive = (id: string): string => {
  const plugin = installation.plugins.find(item => item.id === id);
  assert.ok(plugin !== undefined); return "file:" + plugin.archive;
};
const recordKey = (...parts: readonly string[]): string => parts.map(part => encodeURIComponent(part) + "/").join("");
const range = (prefix: string) => ({ from: prefix, to: prefix.slice(0, -1) + "0" });
interface Lifetime { readonly installationId: string; readonly data: string; readonly key: string; readonly value: string }
async function storedLifetime(data: string, source?: Lifetime): Promise<Lifetime> {
  const orm = await openDatabase(data);
  try {
    const storage = pluginStorage(orm), key = recordKey("notes", "carol/rules");
    const selected = await storage.read("installation", key);
    assert.ok(selected !== undefined);
    const value = selected.value;
    assert.ok(value !== null && typeof value === "object" && "data" in value && typeof value.data === "string"
      && "installationId" in value && typeof value.installationId === "string");
    const current = await storage.list("state", range(recordKey("notes", "carol/rules", value.data, "carol/rules/last-task")));
    assert.equal(current.length, 1, "the canonical current data set must contain exactly one owner/item row");
    const row = current[0]!;
    assert.ok(row.value !== null && typeof row.value === "object" && "value" in row.value && typeof row.value.value === "string");
    if (source !== undefined) {
      assert.notEqual(value.installationId, source.installationId);
      assert.notEqual(value.data, source.data);
      const previous = "previous" in value ? value.previous : undefined;
      assert.ok(previous !== null && typeof previous === "object" && "data" in previous && previous.data === source.data);
      const retained = await storage.list("state", range(recordKey("notes", "carol/rules", source.data, "carol/rules/last-task")));
      assert.equal(retained.length, 1, "the exact previous data set remains the rollback anchor");
      assert.equal(retained[0]!.key, source.key);
      const prior = retained[0]!.value;
      assert.ok(prior !== null && typeof prior === "object" && "value" in prior);
      assert.equal(prior.value, source.value);
      assert.equal(await storage.read("archive", key), undefined, "reuse consumes the reviewed archive record");
      assert.deepEqual(await storage.list("settings", range(recordKey("notes", "carol/rules", source.installationId))), [], "the old settings installation namespace is retired");
    }
    return { installationId: value.installationId, data: value.data, key: row.key, value: row.value.value };
  } finally { await closeDatabase(orm); }
}

test("two actual Notes lifetimes explicitly reuse kept ordinary data in a new namespace without old grants or replay", () => withData(async data => {
  const first = conversation(data);
  let task: { readonly id: string; readonly title: string } | undefined;
  try {
    for (const id of ids) {
      const installed = result<{ operation: string; status: string }>(await sendReviewed(first, reviewedInstall(archive(id))));
      assert.equal(installed.status, "selected");
      assert.equal(result<{ status: string }>(await first.send(request("operation", { plugin: id, operation: installed.operation }))).status, "selected");
    }
    for (const grant of grants) result(await first.send(grant));
    task = result(await first.send(request("call", { operation: "acme/projects/create-task", input: { projectId: "p1", title: "abcd" } })));
    assert.ok(task !== undefined && task !== null && typeof task === "object");
    assert.equal(task.title, "[Team] abcd");
    assert.deepEqual(result<readonly { status: string }[]>(await first.send(request("state"))).map(item => item.status), ["running", "running", "running"]);
  } finally { await first.end(); }
  assert.ok(task !== undefined);
  // Every observer and its writer has drained before another database/Host owner opens.
  const old = await storedLifetime(data);
  assert.equal(old.value, task.id);
  const second = conversation(data);
  try {
    const removed = result<{ status: string }>(await sendReviewed(second, reviewedRemoval("carol/rules")));
    assert.equal(removed.status, "removed");
    const preview = result<{ preview: string; operation: string; choices: readonly string[]; reuse: { data: { set: string }; transfers: readonly string[]; clears: readonly string[] } }>(await second.send(request("preview", { source: archive("carol/rules") })));
    assert.deepEqual(preview.choices, ["reuse"]);
    assert.equal(preview.reuse.data.set, "copy");
    assert.deepEqual(preview.reuse.transfers, ["ordinary-data", "settings"]);
    assert.deepEqual(preview.reuse.clears, ["old-namespace", "tokens", "grants"]);
    // The ordinary CLI default stays fresh. It must not silently consent to reuse.
    const notConsented = await second.send(request("install", { preview: preview.preview }));
    assert.equal(notConsented.ok, false); assert.equal(notConsented.error?.code, "review-mismatch");
    const reused = result<{ operation: string; status: string }>(await second.send(request("install", { preview: preview.preview, choice: "reuse" })));
    assert.equal(reused.operation, preview.operation); assert.equal(reused.status, "selected");
    assert.equal(result<{ status: string }>(await second.send(request("operation", { plugin: "carol/rules", operation: preview.operation }))).status, "selected");
    assert.deepEqual(result<{ grants: readonly unknown[] }>(await second.send(request("permissions", { plugin: "carol/rules" }))).grants, []);
    assert.deepEqual(result<readonly { id: string; title: string }[]>(await second.send(request("note.list"))).map(note => ({ id: note.id, title: note.title })), [task]);
    const states = result<readonly { plugin: string; status: string }[]>(await second.send(request("state")));
    assert.equal(states.find(item => item.plugin === "carol/rules")?.status, "running");
  } finally { await second.end(); }
  const copied = await storedLifetime(data, old);
  assert.equal(copied.value, old.value);
  assert.notEqual(copied.key, old.key, "the new current data set is distinct from its retained previous rollback anchor");
}));
