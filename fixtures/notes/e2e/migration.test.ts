import assert from "node:assert/strict";
import { test } from "node:test";
import { conversation, installation, installOnce, request, result, withData } from "./process.ts";
import { reviewedInstall, sendReviewed } from "./reviewed.ts";

installOnce({ migration: true });
const plugin = "ivy/counter";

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
