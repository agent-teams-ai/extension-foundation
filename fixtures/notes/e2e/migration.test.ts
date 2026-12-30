import assert from "node:assert/strict";
import { test } from "node:test";
import { conversation, installation, installOnce, request, result, withData } from "./process.ts";
import { reviewedInstall, sendReviewed } from "./reviewed.ts";
import { closeDatabase, openDatabase } from "../src/db/orm.ts";
import { pluginStorage } from "../src/db/plugin-storage.ts";

installOnce({ migration: true });
const plugin = "ivy/counter";

async function selected(data: string) {
  const orm = await openDatabase(data);
  try {
    const row = await pluginStorage(orm).read("installation", "notes/ivy%2Fcounter/");
    assert.ok(row !== undefined);
    return row.value as { digest: string; generation: number; data: string; installationId: string;
      previous?: { data: string }; pending?: { binding: { operation: string; action: string } };
      receipts: readonly { status: string; binding: { operation: string; action: string } }[] };
  } finally { await closeDatabase(orm); }
}

test("installed plugin migrates a populated value up and rolls a changed value down", () => withData(async data => {
  const before = installation.extra.find(item => item.id === plugin && item.manifest.version === "1.0.0");
  const after = installation.extra.find(item => item.id === plugin && item.manifest.version === "2.0.0");
  assert.ok(before !== undefined && after !== undefined);
  const app = conversation(data);
  try {
    assert.equal(result<{ status: string }>(await sendReviewed(app, reviewedInstall("file:" + before.archive))).status, "selected");
    const call = (operation: string, input: object = {}) => app.send(request("call", { operation: plugin + "/" + operation, input }));
    assert.deepEqual(result(await call("write", { value: 7 })), { value: 7 });
    assert.deepEqual(result(await call("read")), { value: 7, format: "count" });
    const update = result<{ preview: string; operation: string; update: { data: { set: string; steps: readonly { state: string; name: string }[] } } }>(await app.send(request("preview", { source: "file:" + after.archive })));
    assert.equal(update.update.data.set, "copy");
    assert.deepEqual(update.update.data.steps, [{ state: "ivy/counter/value", name: "amount" }]);
    const changed = result<{ operation: string; status: string }>(await app.send(request("update", { preview: update.preview })));
    assert.equal(changed.operation, update.operation);
    assert.equal(changed.status, "selected");
    assert.deepEqual(result(await call("read")), { value: 7, format: "amount" });
    assert.deepEqual(result(await call("write", { value: 11 })), { value: 11 });
    const rollback = result<{ preview: string; operation: string; choices: readonly string[] }>(await app.send(request("previewRollback", { plugin })));
    assert.ok(rollback.choices.includes("keep"));
    const restored = result<{ operation: string; status: string }>(await app.send(request("rollback", { preview: rollback.preview, data: "keep" })));
    assert.equal(restored.operation, rollback.operation);
    assert.equal(restored.status, "selected");
    assert.deepEqual(result(await call("read")), { value: 11, format: "count" });
  } finally { await app.end(); }
}));


test("updating a disabled installed plugin preserves its flag and migrated value", () => withData(async data => {
  const before = installation.extra.find(item => item.id === plugin && item.manifest.version === "1.0.0");
  const after = installation.extra.find(item => item.id === plugin && item.manifest.version === "2.0.0");
  assert.ok(before !== undefined && after !== undefined);
  const app = conversation(data);
  try {
    assert.equal(result<{ status: string }>(await sendReviewed(app, reviewedInstall("file:" + before.archive))).status, "selected");
    const call = (operation: string, input: object = {}) => app.send(request("call", { operation: plugin + "/" + operation, input }));
    assert.deepEqual(result(await call("write", { value: 7 })), { value: 7 });
    type View = { plugin: string; revision: number; enabled: boolean; status: string };
    const view = async () => {
      const found = result<View[]>(await app.send(request("state"))).find(item => item.plugin === plugin);
      assert.ok(found !== undefined);
      return found;
    };
    const installed = await view();
    assert.equal(installed.enabled, true);
    result(await app.send(request("disable", { plugin, revision: installed.revision })));
    const disabled = await view();
    assert.equal(disabled.enabled, false);
    assert.equal(disabled.status, "disabled");
    const update = result<{ preview: string; operation: string; update: { data: { set: string; steps: readonly { state: string; name: string }[] } } }>(await app.send(request("preview", { source: "file:" + after.archive })));
    assert.equal(update.update.data.set, "copy");
    assert.deepEqual(update.update.data.steps, [{ state: "ivy/counter/value", name: "amount" }]);
    const changed = result<{ operation: string; status: string }>(await app.send(request("update", { preview: update.preview })));
    assert.equal(changed.operation, update.operation);
    assert.equal(changed.status, "selected");
    const updated = await view();
    assert.equal(updated.enabled, false);
    assert.equal(updated.status, "disabled");
    result(await app.send(request("enable", { plugin, revision: updated.revision })));
    const enabled = await view();
    assert.equal(enabled.enabled, true);
    assert.equal(enabled.status, "running");
    assert.deepEqual(result(await call("read")), { value: 7, format: "amount" });
  } finally { await app.end(); }
}));

test("a killed rollback recovers its original committed operation and migrated data", () => withData(async data => {
  const before = installation.extra.find(item => item.id === plugin && item.manifest.version === "1.0.0");
  const after = installation.extra.find(item => item.id === plugin && item.manifest.version === "2.0.0");
  assert.ok(before !== undefined && after !== undefined);
  const first = conversation(data);
  try {
    assert.equal(result<{ status: string }>(await sendReviewed(first, reviewedInstall("file:" + before.archive))).status, "selected");
    const call = (operation: string, input: object = {}) => first.send(request("call", { operation: plugin + "/" + operation, input }));
    assert.deepEqual(result(await call("write", { value: 7 })), { value: 7 });
    const shown = result<{ preview: string }>(await first.send(request("preview", { source: "file:" + after.archive })));
    assert.equal(result<{ status: string }>(await first.send(request("update", { preview: shown.preview }))).status, "selected");
    assert.deepEqual(result(await call("read")), { value: 7, format: "amount" });
    assert.deepEqual(result(await call("write", { value: 11 })), { value: 11 });
  } finally { await first.end(); }
  const original = await selected(data);
  assert.equal(original.digest, after.digest);
  assert.ok(original.previous !== undefined);

  const interrupted = conversation(data, { NOTES_KILL: "after:rollback:" + before.digest });
  const shown = result<{ preview: string; operation: string; choices: readonly string[] }>(await interrupted.send(request("previewRollback", { plugin })));
  assert.ok(shown.choices.includes("keep"));
  await assert.rejects(interrupted.send(request("rollback", { preview: shown.preview, data: "keep" })), /process ended/u);
  const exit = await interrupted.exited;
  assert.ok(exit.signal === "SIGKILL" || (process.platform === "win32" && exit.code === 1), JSON.stringify(exit));
  const committed = await selected(data);
  assert.equal(committed.digest, before.digest);
  assert.equal(committed.generation, original.generation + 1);
  assert.equal(committed.installationId, original.installationId);
  assert.notEqual(committed.data, original.data);
  assert.equal(committed.previous?.data, original.previous.data);
  assert.equal(committed.receipts.filter(receipt => receipt.binding.operation === shown.operation && receipt.binding.action === "rollback" && receipt.status === "committed").length, 1);

  const reopened = conversation(data);
  try {
    const status = result<{ operation: string; status: string }>(await reopened.send(request("operation", { plugin, operation: shown.operation })));
    assert.equal(status.operation, shown.operation);
    assert.equal(status.status, "selected");
    assert.deepEqual(result(await reopened.send(request("call", { operation: plugin + "/read", input: {} }))), { value: 11, format: "count" });
  } finally { await reopened.end(); }
  const recovered = await selected(data);
  assert.equal(recovered.digest, committed.digest);
  assert.equal(recovered.generation, committed.generation);
  assert.equal(recovered.data, committed.data);
  assert.equal(recovered.receipts.filter(receipt => receipt.binding.operation === shown.operation).length, 1);
  const again = conversation(data);
  try {
    const second = result<{ preview: string; operation: string; choices: readonly string[] }>(await again.send(request("previewRollback", { plugin })));
    assert.ok(second.choices.includes("before-update"));
    const restored = result<{ operation: string; status: string }>(await again.send(request("rollback", { preview: second.preview, data: "before-update" })));
    assert.equal(restored.operation, second.operation);
    assert.equal(restored.status, "selected");
    assert.deepEqual(result(await again.send(request("call", { operation: plugin + "/read", input: {} }))), { value: 7, format: "count" });
  } finally { await again.end(); }
  const restored = await selected(data);
  assert.equal(restored.generation, recovered.generation + 1);
  assert.equal(restored.data, original.previous.data);
}));

test("a rollback killed before publication keeps the complete newer selection", () => withData(async data => {
  const before = installation.extra.find(item => item.id === plugin && item.manifest.version === "1.0.0");
  const after = installation.extra.find(item => item.id === plugin && item.manifest.version === "2.0.0");
  assert.ok(before !== undefined && after !== undefined);
  const first = conversation(data);
  try {
    assert.equal(result<{ status: string }>(await sendReviewed(first, reviewedInstall("file:" + before.archive))).status, "selected");
    const call = (operation: string, input: object = {}) => first.send(request("call", { operation: plugin + "/" + operation, input }));
    assert.deepEqual(result(await call("write", { value: 7 })), { value: 7 });
    const update = result<{ preview: string }>(await first.send(request("preview", { source: "file:" + after.archive })));
    assert.equal(result<{ status: string }>(await first.send(request("update", { preview: update.preview }))).status, "selected");
    assert.deepEqual(result(await call("write", { value: 11 })), { value: 11 });
  } finally { await first.end(); }
  const original = await selected(data);
  assert.equal(original.digest, after.digest);
  assert.ok(original.previous !== undefined);
  const interrupted = conversation(data, { NOTES_KILL: "before:rollback:" + before.digest });
  const shown = result<{ preview: string; operation: string; choices: readonly string[] }>(await interrupted.send(request("previewRollback", { plugin })));
  assert.ok(shown.choices.includes("keep"));
  await assert.rejects(interrupted.send(request("rollback", { preview: shown.preview, data: "keep" })), /process ended/u);
  const exit = await interrupted.exited;
  assert.ok(exit.signal === "SIGKILL" || (process.platform === "win32" && exit.code === 1), JSON.stringify(exit));
  const interruptedSelection = await selected(data);
  assert.equal(interruptedSelection.digest, original.digest);
  assert.equal(interruptedSelection.generation, original.generation);
  assert.equal(interruptedSelection.installationId, original.installationId);
  assert.equal(interruptedSelection.data, original.data);
  assert.deepEqual(interruptedSelection.previous, original.previous);
  assert.equal(interruptedSelection.pending?.binding.operation, shown.operation);
  assert.equal(interruptedSelection.pending?.binding.action, "rollback");
  assert.equal(interruptedSelection.receipts.filter(receipt => receipt.binding.operation === shown.operation && receipt.status === "committed").length, 0);

  const reopened = conversation(data);
  try {
    const status = result<{ operation: string; status: string }>(await reopened.send(request("operation", { plugin, operation: shown.operation })));
    assert.equal(status.operation, shown.operation);
    assert.ok(status.status === "pending" || status.status === "refused", "unresolved or fenced refusal only");
    assert.deepEqual(result(await reopened.send(request("call", { operation: plugin + "/read", input: {} }))), { value: 11, format: "amount" });
  } finally { await reopened.end(); }
  const recovered = await selected(data);
  assert.equal(recovered.digest, original.digest);
  assert.equal(recovered.generation, original.generation);
  assert.equal(recovered.installationId, original.installationId);
  assert.equal(recovered.data, original.data);
  assert.deepEqual(recovered.previous, original.previous);
  assert.equal(recovered.receipts.filter(receipt => receipt.binding.operation === shown.operation && receipt.status === "committed").length, 0);
}));
