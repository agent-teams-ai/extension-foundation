import assert from "node:assert/strict";
import { test } from "node:test";
import { closeDatabase, openDatabase } from "../src/db/orm.ts";
import { pluginStorage } from "../src/db/plugin-storage.ts";
import { conversation, installation, installOnce, request, result, withData } from "./process.ts";
import { reviewedInstall, sendReviewed } from "./reviewed.ts";
import { certificate, serve } from "./network.ts";
import type { ServerResponse } from "node:http";

installOnce({ copyFixture: true });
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

test("a busy copying update keeps the old running version and a fresh review later selects the new version", async () => {
  let held: ServerResponse | undefined;
  let responseSettled = false;
  const server = await serve((url, response) => {
    if (url === "/hang") {
      held = response;
      response.once("finish", () => { responseSettled = true; process.stderr.write('{"phase":"http-response-finished"}\n'); });
      response.once("close", () => { responseSettled = true; process.stderr.write('{"phase":"http-response-closed"}\n'); });
    } else response.end("ok");
  });
  await withData(async data => {
    const old = installation.extra.find(item => item.id === plugin && item.manifest.version === "1.0.0");
    const next = installation.extra.find(item => item.id === plugin && item.manifest.version === "3.0.0");
    assert.ok(old !== undefined && next !== undefined);
    const app = conversation(data, { NODE_EXTRA_CA_CERTS: certificate, NOTES_ALLOW: server.origin });
    let outstanding: number | undefined;
    let failure: unknown;
    try {
      result(await sendReviewed(app, reviewedInstall("file:" + old.archive)));
      result(await app.send(request("saveSettings", { plugin, values: { url: server.origin, key: "s3cret" }, shown: { key: [server.origin] } })));
      result(await app.send(request("allow", { plugin, grants: [{ contribution: "dave/sender/deliver", target: "host/http.request", object: "every", lasts: "always" }] })));
      assert.deepEqual(result(await app.send(request("call", { operation: "dave/sender/status", input: {} }))), { ok: true });
      const shown = result<{ preview: string; operation: string; update: { data: { set: string } } }>(await app.send(request("preview", { source: "file:" + next.archive })));
      assert.equal(shown.update.data.set, "copy");
      const begun = result<{ call: number }>(await app.send(request("begin", { operation: "dave/sender/send", input: { text: "hang" } })));
      outstanding = begun.call;
      await server.received(1);
      assert.ok(held !== undefined && held.socket !== null && !held.socket.destroyed && !responseSettled);
      assert.deepEqual(result(await app.send(request("call", { operation: "dave/sender/read-sent", input: {} }))), { value: "" });
      const submitted = result<{ status: string; operation: string; code?: string }>(await app.send(request("update", { preview: shown.preview })));
      process.stderr.write(JSON.stringify({ phase: "update-submitted", result: submitted }) + "\n");
      assert.equal(submitted.operation, shown.operation);
      let outcome = submitted;
      const deadline = Date.now() + 20_000;
      while (outcome.status === "pending" && Date.now() < deadline) {
        await new Promise(resolve => setTimeout(resolve, 250));
        outcome = result(await app.send(request("operation", { plugin, operation: shown.operation })));
      }
      process.stderr.write(JSON.stringify({ phase: "original-operation", result: outcome }) + "\n");
      assert.equal(outcome.operation, shown.operation);
      assert.equal(outcome.status, "refused");
      assert.equal(outcome.code, "plugin-busy");
      assert.ok(held !== undefined && held.socket !== null && !held.socket.destroyed && !responseSettled, "the real request must still be open at refusal");
      const state = result<readonly { plugin: string; version: string; status: string }[]>(await app.send(request("state")));
      assert.deepEqual(state.filter(view => view.plugin === plugin).map(view => [view.version, view.status]), [["1.0.0", "running"]]);
      assert.deepEqual(result(await app.send(request("call", { operation: "dave/sender/status", input: {} }))), { ok: true });
      assert.ok(held !== undefined);
      held.end("ok");
      const finished = await app.send(request("finish", { call: begun.call }));
      process.stderr.write(JSON.stringify({ phase: "caller-result", result: finished }) + "\n");
      assert.ok(finished.ok || finished.error?.code === "timeout");
      outstanding = undefined;
      const read = () => app.send(request("call", { operation: "dave/sender/read-sent", input: {} }));
      const settleDeadline = Date.now() + 10_000;
      let value = result<{ value: string }>(await read());
      while (value.value !== "hang" && Date.now() < settleDeadline) {
        await new Promise(resolve => setTimeout(resolve, 100));
        value = result(await read());
      }
      assert.equal(value.value, "hang", "the original plugin callback wrote state after the HTTP response");
      assert.equal(responseSettled, true);
      const history = () => app.send(request("history"));
      const done = (reply: Awaited<ReturnType<typeof history>>) => result<{ activities: readonly { started: { target: string }; result: string }[] }>(reply)
        .activities.some(activity => activity.started.target === "dave/sender/send" && activity.result === "done");
      let completed = done(await history());
      while (!completed && Date.now() < settleDeadline) {
        await new Promise(resolve => setTimeout(resolve, 100));
        completed = done(await history());
      }
      assert.ok(completed, "the original operation must finish");
      process.stderr.write('{"phase":"physical-call-settled"}\n');
      const fresh = result<{ preview: string; operation: string; update: { data: { set: string } } }>(await app.send(request("preview", { source: "file:" + next.archive })));
      assert.notEqual(fresh.operation, shown.operation);
      assert.equal(fresh.update.data.set, "copy");
      const selected = result<{ status: string; operation: string }>(await app.send(request("update", { preview: fresh.preview })));
      process.stderr.write(JSON.stringify({ phase: "fresh-update", result: selected }) + "\n");
      assert.equal(selected.status, "selected");
      assert.equal(selected.operation, fresh.operation);
      assert.deepEqual(result(await app.send(request("call", { operation: "dave/sender/status", input: {} }))), { ok: false });
    } catch (error) { failure = error; }
    finally {
      held?.end();
      try {
        if (outstanding !== undefined) result(await app.send(request("finish", { call: outstanding })));
        await app.end();
      } catch (error) { if (failure === undefined) failure = error; }
    }
    if (failure !== undefined) throw failure;
    const final = await selection(data);
    assert.equal(final.digest, next.digest);
    assert.equal(final.generation, 2);
  });
});
