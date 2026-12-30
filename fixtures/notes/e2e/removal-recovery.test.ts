import assert from "node:assert/strict";
import { test } from "node:test";
import { closeDatabase, openDatabase } from "../src/db/orm.ts";
import { pluginStorage } from "../src/db/plugin-storage.ts";
import { conversation, installation, installOnce, request, result, withData } from "./process.ts";
import { reviewedInstall, reviewedRemoval, sendReviewed } from "./reviewed.ts";

installOnce({ migration: true });
const plugin = "ivy/counter";
async function slot(data: string) {
  const orm = await openDatabase(data);
  try {
    const row = await pluginStorage(orm).read("installation", "notes/ivy%2Fcounter/");
    assert.ok(row !== undefined);
    return row.value as { vacant?: boolean; data?: string; installationId?: string; digest?: string; generation?: number;
      receipts: readonly { status: string; binding: { operation: string; action: string; choice: string } }[] };
  } finally { await closeDatabase(orm); }
}
async function archiveIdentity(data: string) {
  const orm = await openDatabase(data);
  try {
    const row = await pluginStorage(orm).read("archive", "notes/ivy%2Fcounter/");
    assert.ok(row !== undefined);
    const value = row.value as { installationId: string; digest: string; data: string };
    return { plugin, mode: "reuse", installationId: value.installationId, revision: row.revision, digest: value.digest, data: value.data };
  } finally { await closeDatabase(orm); }
}
async function oldData(data: string, set: string) {
  const orm = await openDatabase(data);
  try {
    const storage = pluginStorage(orm);
    const key = (...parts: readonly string[]) => parts.map(part => encodeURIComponent(part) + "/").join("");
    const prefix = key("notes", plugin, set, "ivy/counter/value");
    return { rows: await storage.list("state", { from: prefix, to: prefix.slice(0, -1) + "0" }),
      archive: await storage.read("archive", key("notes", plugin)) };
  } finally { await closeDatabase(orm); }
}

test("a committed keep removal survives restart and explicitly reuses populated data", () => withData(async data => {
  const source = installation.extra.find(item => item.id === plugin && item.manifest.version === "1.0.0");
  assert.ok(source !== undefined);
  const first = conversation(data);
  try {
    assert.equal(result<{ status: string }>(await sendReviewed(first, reviewedInstall("file:" + source.archive))).status, "selected");
    assert.deepEqual(result(await first.send(request("call", { operation: plugin + "/write", input: { value: 7 } }))), { value: 7 });
  } finally { await first.end(); }
  const original = await slot(data);
  assert.equal(typeof original.installationId, "string");
  assert.equal(typeof original.data, "string");

  const interrupted = conversation(data, { NOTES_KILL: "after:remove:" + plugin });
  const shown = result<{ preview: string; operation: string; choices: readonly string[] }>(await interrupted.send(request("previewRemoval", { plugin })));
  assert.ok(shown.choices.includes("keep"));
  await assert.rejects(interrupted.send(request("remove", { preview: shown.preview, choice: "keep" })), /process ended/u);
  const exit = await interrupted.exited;
  assert.ok(exit.signal === "SIGKILL" || (process.platform === "win32" && exit.code === 1), JSON.stringify(exit));
  const removed = await slot(data);
  assert.equal(removed.vacant, true);
  assert.equal(removed.receipts.filter(receipt => receipt.binding.operation === shown.operation && receipt.binding.action === "remove" && receipt.status === "committed").length, 1);

  const reopened = conversation(data);
  try {
    const recovered = result<{ operation: string; status: string }>(await reopened.send(request("operation", { plugin, operation: shown.operation })));
    assert.equal(recovered.operation, shown.operation);
    assert.equal(recovered.status, "removed");
    assert.equal(result<readonly { plugin: string }[]>(await reopened.send(request("state"))).some(item => item.plugin === plugin), false);
    const reuse = result<{ preview: string; choices: readonly string[] }>(await reopened.send(request("preview", { source: "file:" + source.archive })));
    assert.ok(reuse.choices.includes("reuse"));
    const noChoice = await reopened.send(request("install", { preview: reuse.preview }));
    assert.equal(noChoice.ok, false);
    assert.equal(noChoice.error?.code, "review-mismatch");
    assert.equal(result<{ status: string }>(await reopened.send(request("install", { preview: reuse.preview, choice: "reuse" }))).status, "selected");
    assert.deepEqual(result(await reopened.send(request("call", { operation: plugin + "/read", input: {} }))), { value: 7, format: "count" });
  } finally { await reopened.end(); }
  const installed = await slot(data);
  assert.notEqual(installed.installationId, original.installationId);
  assert.notEqual(installed.data, original.data);
}));

test("a committed reviewed reuse survives restart without a second publication", () => withData(async data => {
  const source = installation.extra.find(item => item.id === plugin && item.manifest.version === "1.0.0");
  assert.ok(source !== undefined);
  const first = conversation(data);
  try {
    assert.equal(result<{ status: string }>(await sendReviewed(first, reviewedInstall("file:" + source.archive))).status, "selected");
    assert.deepEqual(result(await first.send(request("call", { operation: plugin + "/write", input: { value: 7 } }))), { value: 7 });
  } finally { await first.end(); }
  const original = await slot(data);
  assert.equal(typeof original.installationId, "string");
  assert.equal(typeof original.data, "string");
  const removal = conversation(data);
  try {
    assert.equal(result<{ status: string }>(await sendReviewed(removal, reviewedRemoval(plugin, "keep"))).status, "removed");
  } finally { await removal.end(); }
  assert.equal((await slot(data)).vacant, true);
  const archive = await archiveIdentity(data);
  assert.equal(archive.installationId, original.installationId);
  assert.equal(archive.data, original.data);
  assert.equal(archive.digest, source.digest);

  const target = Buffer.from(JSON.stringify(archive)).toString("base64url");
  const interrupted = conversation(data, { NOTES_KILL: "after:reuse:" + target });
  const shown = result<{ preview: string; operation: string; choices: readonly string[] }>(await interrupted.send(request("preview", { source: "file:" + source.archive })));
  assert.ok(shown.choices.includes("reuse"));
  await assert.rejects(interrupted.send(request("install", { preview: shown.preview, choice: "reuse" })), /process ended/u);
  const exit = await interrupted.exited;
  assert.ok(exit.signal === "SIGKILL" || (process.platform === "win32" && exit.code === 1), JSON.stringify(exit));
  const committed = await slot(data);
  assert.equal(committed.digest, source.digest);
  assert.notEqual(committed.installationId, original.installationId);
  assert.notEqual(committed.data, original.data);
  const receipts = committed.receipts.filter(receipt => receipt.binding.operation === shown.operation && receipt.binding.action === "install" && receipt.status === "committed");
  assert.equal(receipts.length, 1);
  const { plugin: _plugin, ...choice } = archive;
  assert.deepEqual(JSON.parse(receipts[0]!.binding.choice), choice);

  const reopened = conversation(data);
  try {
    const recovered = result<{ operation: string; status: string }>(await reopened.send(request("operation", { plugin, operation: shown.operation })));
    assert.equal(recovered.operation, shown.operation);
    assert.equal(recovered.status, "selected");
    assert.deepEqual(result(await reopened.send(request("call", { operation: plugin + "/read", input: {} }))), { value: 7, format: "count" });
  } finally { await reopened.end(); }
  const recovered = await slot(data);
  assert.equal(recovered.installationId, committed.installationId);
  assert.equal(recovered.data, committed.data);
  assert.equal(recovered.generation, committed.generation);
  assert.equal(recovered.receipts.filter(receipt => receipt.binding.operation === shown.operation).length, 1);
}));

test("a committed delete removal recovers and a fresh install cannot read deleted data", () => withData(async data => {
  const source = installation.extra.find(item => item.id === plugin && item.manifest.version === "1.0.0");
  assert.ok(source !== undefined);
  const first = conversation(data);
  try {
    assert.equal(result<{ status: string }>(await sendReviewed(first, reviewedInstall("file:" + source.archive))).status, "selected");
    assert.deepEqual(result(await first.send(request("call", { operation: plugin + "/write", input: { value: 7 } }))), { value: 7 });
  } finally { await first.end(); }
  const original = await slot(data);
  assert.equal(typeof original.installationId, "string");
  assert.equal(typeof original.data, "string");
  assert.equal((await oldData(data, original.data!)).rows.length, 1, "the old data is physically populated");

  const interrupted = conversation(data, { NOTES_KILL: "after:remove:" + plugin });
  const shown = result<{ preview: string; operation: string; choices: readonly string[] }>(await interrupted.send(request("previewRemoval", { plugin })));
  assert.ok(shown.choices.includes("delete"));
  await assert.rejects(interrupted.send(request("remove", { preview: shown.preview, choice: "delete" })), /process ended/u);
  const exit = await interrupted.exited;
  assert.ok(exit.signal === "SIGKILL" || (process.platform === "win32" && exit.code === 1), JSON.stringify(exit));
  const removed = await slot(data);
  assert.equal(removed.vacant, true);
  const receipts = removed.receipts.filter(receipt => receipt.binding.operation === shown.operation && receipt.binding.action === "remove" && receipt.status === "committed");
  assert.equal(receipts.length, 1);
  const choice = JSON.parse(receipts[0]!.binding.choice) as { mode: string; removedAt: number; expiresAt: number };
  assert.equal(choice.mode, "delete");
  assert.equal(choice.expiresAt, choice.removedAt);
  const retained = await oldData(data, original.data!);
  assert.ok(retained.archive !== undefined, "the durable archive remains until deletion completes");

  const reopened = conversation(data);
  try {
    const recovered = result<{ operation: string; status: string }>(await reopened.send(request("operation", { plugin, operation: shown.operation })));
    assert.equal(recovered.operation, shown.operation);
    assert.equal(recovered.status, "removed");
    const preview = result<{ preview: string; choices: readonly string[] }>(await reopened.send(request("preview", { source: "file:" + source.archive })));
    assert.deepEqual(preview.choices, ["fresh"]);
    assert.equal(result<{ status: string }>(await reopened.send(request("install", { preview: preview.preview, choice: "fresh" }))).status, "selected");
    assert.deepEqual(result(await reopened.send(request("call", { operation: plugin + "/read", input: {} }))), { value: 0, format: "count" });
  } finally { await reopened.end(); }
  const installed = await slot(data);
  assert.notEqual(installed.installationId, original.installationId);
  assert.notEqual(installed.data, original.data);
  const deleted = await oldData(data, original.data!);
  assert.equal(deleted.rows.length, 0);
  assert.equal(deleted.archive, undefined);
}));
