import assert from "node:assert/strict";
import { test } from "node:test";
import { closeDatabase, openDatabase } from "../src/db/orm.ts";
import { pluginStorage } from "../src/db/plugin-storage.ts";
import { conversation, installation, installOnce, request, result, withData } from "./process.ts";
import { reviewedInstall, sendReviewed } from "./reviewed.ts";

installOnce();
const plugin = "dave/sender";
const key = "notes/dave%2Fsender/";

async function selection(data: string) {
  const orm = await openDatabase(data);
  try {
    const row = await pluginStorage(orm).read("installation", key);
    assert.ok(row !== undefined);
    return row.value as { digest: string; generation: number; data: string; installationId: string;
      receipts: readonly { status: string; binding: { operation: string; action: string } }[] };
  } finally { await closeDatabase(orm); }
}

test("a killed process recovers the committed reviewed update without another switch", () => withData(async data => {
  const old = installation.extra.find(item => item.id === plugin && item.manifest.version === "1.0.0");
  const next = installation.extra.find(item => item.id === plugin && item.manifest.version === "2.0.0");
  assert.ok(old !== undefined && next !== undefined);
  const first = conversation(data);
  let note: { id: string };
  try {
    result(await sendReviewed(first, reviewedInstall("file:" + old.archive)));
    note = result<{ id: string }>(await first.send(request("note.add", { project: "p1", title: "kept", text: "body" })));
  } finally { await first.end(); }
  const before = await selection(data);
  assert.equal(before.digest, old.digest);

  const interrupted = conversation(data, { NOTES_KILL: "after:update:" + next.digest });
  const shown = result<{ preview: string; operation: string }>(await interrupted.send(request("preview", { source: "file:" + next.archive })));
  await assert.rejects(interrupted.send(request("update", { preview: shown.preview })), /process ended/u);
  const exit = await interrupted.exited;
  assert.ok(exit.signal === "SIGKILL" || (process.platform === "win32" && exit.code === 1), JSON.stringify(exit));
  const committed = await selection(data);
  assert.equal(committed.digest, next.digest);
  assert.equal(committed.generation, before.generation + 1);
  assert.equal(committed.installationId, before.installationId);
  assert.equal(committed.data, before.data);
  assert.equal(committed.receipts.filter(row => row.binding.operation === shown.operation && row.binding.action === "update" && row.status === "committed").length, 1);

  const reopened = conversation(data);
  try {
    const status = result<{ operation: string; status: string }>(await reopened.send(request("operation", { plugin, operation: shown.operation })));
    assert.equal(status.operation, shown.operation);
    assert.equal(status.status, "selected");
    assert.deepEqual(result(await reopened.send(request("note.list"))), [{ ...note, project: "p1", title: "kept", text: "body" }]);
    const views = result<readonly { plugin: string; status: string }[]>(await reopened.send(request("state")));
    assert.equal(views.find(view => view.plugin === plugin)?.status, "running");
  } finally { await reopened.end(); }
  const recovered = await selection(data);
  assert.equal(recovered.generation, committed.generation);
  assert.equal(recovered.digest, committed.digest);
  assert.equal(recovered.receipts.filter(row => row.binding.operation === shown.operation).length, 1);
}));
