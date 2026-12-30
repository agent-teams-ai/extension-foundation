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

  const interrupted = conversation(data, { NOTES_KILL: "after:reuse:" + plugin });
  const shown = result<{ preview: string; operation: string; choices: readonly string[] }>(await interrupted.send(request("preview", { source: "file:" + source.archive })));
  assert.ok(shown.choices.includes("reuse"));
  await assert.rejects(interrupted.send(request("install", { preview: shown.preview, choice: "reuse" })), /process ended/u);
  const exit = await interrupted.exited;
  assert.ok(exit.signal === "SIGKILL" || (process.platform === "win32" && exit.code === 1), JSON.stringify(exit));
  const committed = await slot(data);
  assert.equal(committed.digest, source.digest);
  assert.notEqual(committed.installationId, original.installationId);
  assert.notEqual(committed.data, original.data);
  assert.equal(committed.receipts.filter(receipt => receipt.binding.operation === shown.operation && receipt.binding.action === "install" && receipt.binding.choice === "reuse" && receipt.status === "committed").length, 1);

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
