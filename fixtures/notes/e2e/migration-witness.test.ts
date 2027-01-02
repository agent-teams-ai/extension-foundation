import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import type { ServerResponse } from "node:http";
import { closeDatabase, openDatabase } from "../src/db/orm.ts";
import { pluginStorage } from "../src/db/plugin-storage.ts";
import { conversation, installation, installOnce, request, result, withData } from "./process.ts";
import { reviewedInstall, sendReviewed } from "./reviewed.ts";
import { certificate, serve } from "./network.ts";

installOnce({ migration: true, copyFixture: true });

const counter = "ivy/counter";
const ledger = "ivy/ledger";

interface Slot {
  readonly digest: string; readonly generation: number; readonly data: string; readonly installationId: string;
  readonly previous?: { readonly data: string };
}
interface StateRow { readonly set: string; readonly value: unknown; readonly madeFrom?: string }

async function slot(data: string, plugin: string): Promise<Slot> {
  const orm = await openDatabase(data);
  try {
    const row = await pluginStorage(orm).read("installation", "notes/" + encodeURIComponent(plugin) + "/");
    assert.ok(row !== undefined);
    return row.value as Slot;
  } finally { await closeDatabase(orm); }
}

/** Every stored record of one state across all sets, oldest set name first. */
async function stateRows(data: string, plugin: string, state: string): Promise<readonly StateRow[]> {
  const orm = await openDatabase(data);
  try {
    const rows = await pluginStorage(orm).list("state", { from: "", to: "\u{10ffff}" });
    const found: StateRow[] = [];
    for (const row of rows) {
      const parts = row.key.split("/").slice(0, -1).map(decodeURIComponent);
      if (parts.length !== 6 || parts[1] !== plugin || parts[3] !== state) continue;
      const stored = row.value as { readonly value: unknown; readonly madeFrom?: string };
      found.push({ set: parts[2] ?? "", value: stored.value, ...(stored.madeFrom === undefined ? {} : { madeFrom: stored.madeFrom }) });
    }
    return found.toSorted((a, b) => (a.set < b.set ? -1 : a.set > b.set ? 1 : 0));
  } finally { await closeDatabase(orm); }
}

const archive = (plugin: string, version: string) => {
  const built = installation.extra.find(item => item.id === plugin && item.manifest.version === version);
  assert.ok(built !== undefined, plugin + " " + version);
  return built.archive;
};

test("D3 an installed copy writes madeFrom for every migrated record and restores untouched data on rollback", () => withData(async data => {
  const first = conversation(data);
  try {
    assert.equal(result<{ status: string }>(await sendReviewed(first, reviewedInstall("file:" + archive(counter, "1.0.0")))).status, "selected");
    assert.deepEqual(result(await first.send(request("call", { operation: counter + "/write", input: { value: 7 } }))), { value: 7 });
  } finally { await first.end(); }
  const start = await slot(data, counter);
  assert.deepEqual(await stateRows(data, counter, "ivy/counter/value"), [{ set: start.data, value: { count: 7 } }]);

  const second = conversation(data);
  try {
    const shown = result<{ preview: string; update: { data: { set: string; steps: readonly unknown[]; problems: readonly unknown[] } } }>(
      await second.send(request("preview", { source: "file:" + archive(counter, "2.0.0") })));
    assert.equal(shown.update.data.set, "copy");
    assert.deepEqual(shown.update.data.problems, []);
    assert.equal(result<{ status: string }>(await second.send(request("update", { preview: shown.preview }))).status, "selected");
  } finally { await second.end(); }
  const updated = await slot(data, counter);
  assert.notEqual(updated.data, start.data);
  assert.equal(updated.previous?.data, start.data);
  assert.deepEqual(await stateRows(data, counter, "ivy/counter/value"), [
    { set: start.data, value: { count: 7 } },
    { set: updated.data, value: { amount: 7 }, madeFrom: start.data },
  ].toSorted((a, b) => (a.set < b.set ? -1 : 1)));

  // Nothing was written since the copy: rollback restores the untouched record from the retained set.
  const third = conversation(data);
  try {
    assert.deepEqual(result(await third.send(request("call", { operation: counter + "/read", input: {} }))), { value: 7, format: "amount" });
    const shown = result<{ preview: string; choices: readonly string[] }>(await third.send(request("previewRollback", { plugin: counter })));
    assert.ok(shown.choices.includes("keep"));
    assert.equal(result<{ status: string }>(await third.send(request("rollback", { preview: shown.preview, data: "keep" }))).status, "selected");
    assert.deepEqual(result(await third.send(request("call", { operation: counter + "/read", input: {} }))), { value: 7, format: "count" });
  } finally { await third.end(); }
  const rolledBack = await slot(data, counter);
  assert.notEqual(rolledBack.data, updated.data);
  const restored = (await stateRows(data, counter, "ivy/counter/value")).find(row => row.set === rolledBack.data);
  assert.deepEqual(restored, { set: rolledBack.data, value: { count: 7 }, madeFrom: updated.data });
}));

test("D3 a record written after the copy clears lineage and runs the reverse step on rollback", () => withData(async data => {
  const first = conversation(data);
  try {
    assert.equal(result<{ status: string }>(await sendReviewed(first, reviewedInstall("file:" + archive(counter, "1.0.0")))).status, "selected");
    assert.deepEqual(result(await first.send(request("call", { operation: counter + "/write", input: { value: 7 } }))), { value: 7 });
  } finally { await first.end(); }
  const start = await slot(data, counter);
  const second = conversation(data);
  try {
    const shown = result<{ preview: string }>(await second.send(request("preview", { source: "file:" + archive(counter, "2.0.0") })));
    assert.equal(result<{ status: string }>(await second.send(request("update", { preview: shown.preview }))).status, "selected");
  } finally { await second.end(); }
  const updated = await slot(data, counter);
  const third = conversation(data);
  try {
    assert.deepEqual(result(await third.send(request("call", { operation: counter + "/write", input: { value: 11 } }))), { value: 11 });
  } finally { await third.end(); }
  const written = (await stateRows(data, counter, "ivy/counter/value")).find(row => row.set === updated.data);
  assert.deepEqual(written, { set: updated.data, value: { amount: 11 } });
  const fourth = conversation(data);
  try {
    const shown = result<{ preview: string; choices: readonly string[] }>(await fourth.send(request("previewRollback", { plugin: counter })));
    assert.ok(shown.choices.includes("keep"));
    assert.equal(result<{ status: string }>(await fourth.send(request("rollback", { preview: shown.preview, data: "keep" }))).status, "selected");
    assert.deepEqual(result(await fourth.send(request("call", { operation: counter + "/read", input: {} }))), { value: 11, format: "count" });
  } finally { await fourth.end(); }
  const rolledBack = await slot(data, counter);
  const converted = (await stateRows(data, counter, "ivy/counter/value")).find(row => row.set === rolledBack.data);
  assert.deepEqual(converted, { set: rolledBack.data, value: { count: 11 }, madeFrom: updated.data });
  assert.deepEqual((await stateRows(data, counter, "ivy/counter/value")).find(row => row.set === start.data), { set: start.data, value: { count: 7 } });
}));

test("D3 an update whose stored values no longer fit is refused with data-problems and changes nothing", () => withData(async data => {
  const first = conversation(data);
  try {
    assert.equal(result<{ status: string }>(await sendReviewed(first, reviewedInstall("file:" + archive(ledger, "1.0.0")))).status, "selected");
    assert.deepEqual(result(await first.send(request("call", { operation: ledger + "/write", input: { total: 42 } }))), { total: 42 });
    assert.deepEqual(result(await first.send(request("call", { operation: ledger + "/read", input: {} }))), { total: 42, format: "total" });
  } finally { await first.end(); }
  const start = await slot(data, ledger);
  const second = conversation(data);
  try {
    const shown = result<{ preview: string; update: { data: { set: string; steps: readonly unknown[]; problems: readonly { code: string; state: string }[] } } }>(
      await second.send(request("preview", { source: "file:" + archive(ledger, "2.0.0") })));
    assert.equal(shown.update.data.set, "copy");
    assert.deepEqual(shown.update.data.steps, []);
    assert.deepEqual(shown.update.data.problems, [{ code: "value-changed", state: "ivy/ledger/value" }]);
    const refused = await second.send(request("update", { preview: shown.preview }));
    assert.equal(refused.ok, false);
    assert.equal(refused.error?.code, "data-problems");
    assert.deepEqual(result(await second.send(request("call", { operation: ledger + "/read", input: {} }))), { total: 42, format: "total" });
  } finally { await second.end(); }
  const after = await slot(data, ledger);
  assert.equal(after.digest, start.digest);
  assert.equal(after.generation, start.generation);
  assert.equal(after.data, start.data);
  assert.deepEqual(await stateRows(data, ledger, "ivy/ledger/value"), [{ set: start.data, value: { total: 42 } }]);
}));

const sender = "dave/sender";

test("D4 a live update replaces the running generation, refuses the stale write and leaves the neighbour on the final set", async () => {
  let held: ServerResponse | undefined;
  let settled = false;
  const server = await serve((url, response) => {
    if (url === "/hang") {
      held = response;
      response.once("finish", () => { settled = true; });
      response.once("close", () => { settled = true; });
    } else response.end("ok");
  });
  await withData(async data => {
    const app = conversation(data, { NODE_EXTRA_CA_CERTS: certificate, NOTES_ALLOW: server.origin });
    let outstanding: number | undefined;
    try {
      // A neighbour plugin is installed first and keeps working across the replacement.
      const acme = installation.plugins.find(item => item.id === "acme/projects");
      assert.ok(acme !== undefined);
      assert.equal(result<{ status: string }>(await sendReviewed(app, reviewedInstall("file:" + acme.archive))).status, "selected");
      result(await app.send(request("allow", { plugin: "acme/projects",
        grants: [{ contribution: "acme/projects/main", target: "app/issues.create", object: "every", lasts: "always" }] })));
      const neighbour = async () => result<{ id: string; title: string }>(
        await app.send(request("call", { operation: "acme/projects/create-task", input: { projectId: "p1", title: "neighbour" } })));
      assert.equal((await neighbour()).title, "neighbour");

      assert.equal(result<{ status: string }>(await sendReviewed(app, reviewedInstall("file:" + archive(sender, "1.0.0")))).status, "selected");
      result(await app.send(request("saveSettings", { plugin: sender, values: { url: server.origin, key: "s3cret" }, shown: { key: [server.origin] } })));
      result(await app.send(request("allow", { plugin: sender, grants: [{ contribution: sender + "/deliver", target: "host/http.request", object: "every", lasts: "always" }] })));
      assert.deepEqual(result(await app.send(request("call", { operation: sender + "/status", input: {} }))), { ok: true });

      const shown = result<{ preview: string; update: { data: { set: string } } }>(await app.send(request("preview", { source: "file:" + archive(sender, "2.0.0") })));
      assert.equal(shown.update.data.set, "same", "the update keeps the data set and takes no copying hold");
      const begun = result<{ call: number }>(await app.send(request("begin", { operation: sender + "/send", input: { text: "hang" } })));
      outstanding = begun.call;
      await server.received(1);
      assert.ok(held !== undefined && held.socket !== null && !held.socket.destroyed && !settled);
      const replaced = result<{ status: string; operation: string }>(await app.send(request("update", { preview: shown.preview })));
      assert.equal(replaced.operation, shown.operation);
      assert.equal(replaced.status, "selected");
      const views = result<readonly { plugin: string; version: string; status: string }[]>(await app.send(request("state")));
      assert.deepEqual(views.filter(view => view.plugin === sender).map(view => [view.version, view.status]), [["2.0.0", "running"]]);
      assert.equal((await neighbour()).title, "neighbour", "the neighbour still answers on the final set");
      // The in-flight 1.0.0 call finishes after the ownership moved: its write must not land.
      held.end("ok");
      const finished = await app.send(request("finish", { call: begun.call }));
      outstanding = undefined;
      assert.equal(finished.ok, false, "the retired generation's state write is refused");
      assert.equal(finished.error?.code, "failed");
      assert.deepEqual(result(await app.send(request("call", { operation: sender + "/status", input: {} }))), { ok: true });
      assert.equal((await neighbour()).title, "neighbour");
      const final = result<readonly { plugin: string; status: string }[]>(await app.send(request("state")));
      assert.deepEqual(final.filter(view => view.plugin === "acme/projects" || view.plugin === sender).map(view => [view.plugin, view.status]),
        [["acme/projects", "running"], [sender, "running"]]);
    } finally {
      held?.end();
      try {
        if (outstanding !== undefined) result(await app.send(request("finish", { call: outstanding })));
        await app.end();
      } catch (error) { process.stderr.write(String(error) + "\n"); }
    }
    const finalSet = (await slot(data, sender)).data;
    const sentRow = (await stateRows(data, sender, "dave/sender/sent")).find(row => row.set === finalSet);
    assert.equal(sentRow?.value ?? "", "", "the retired generation cannot write after the switch");
  });
});

test("I7 a call arriving under the copying hold is queued and answered by the original generation", async () => {
  let held: ServerResponse | undefined;
  let settled = false;
  const server = await serve((url, response) => {
    if (url === "/hang") {
      held = response;
      response.once("finish", () => { settled = true; });
      response.once("close", () => { settled = true; });
    } else response.end("ok");
  });
  await withData(async data => {
    const app = conversation(data, { NODE_EXTRA_CA_CERTS: certificate, NOTES_ALLOW: server.origin });
    let outstanding: number | undefined;
    try {
      assert.equal(result<{ status: string }>(await sendReviewed(app, reviewedInstall("file:" + archive(sender, "1.0.0")))).status, "selected");
      result(await app.send(request("saveSettings", { plugin: sender, values: { url: server.origin, key: "s3cret" }, shown: { key: [server.origin] } })));
      result(await app.send(request("allow", { plugin: sender, grants: [{ contribution: sender + "/deliver", target: "host/http.request", object: "every", lasts: "always" }] })));
      const shown = result<{ preview: string; operation: string; update: { data: { set: string } } }>(
        await app.send(request("preview", { source: "file:" + archive(sender, "3.0.0") })));
      assert.equal(shown.update.data.set, "copy");
      const begun = result<{ call: number }>(await app.send(request("begin", { operation: sender + "/send", input: { text: "hang" } })));
      outstanding = begun.call;
      await server.received(1);
      const submitted = result<{ status: string; operation: string; code?: string }>(await app.send(request("update", { preview: shown.preview })));
      assert.equal(submitted.operation, shown.operation);
      assert.equal(submitted.status, "pending");
      const queued = await app.send(request("call", { operation: sender + "/read-sent", input: {} }));
      assert.equal(queued.ok, true, JSON.stringify(queued.error));
      assert.deepEqual(queued.result, { value: "" });
      const outcome = result<{ operation: string; status: string; code?: string }>(
        await app.send(request("operation", { plugin: sender, operation: shown.operation })));
      assert.equal(outcome.operation, shown.operation);
      assert.equal(outcome.status, "refused");
      assert.equal(outcome.code, "plugin-busy");
      assert.ok(held !== undefined && held.socket !== null && !held.socket.destroyed && !settled, "the real request is still open at refusal");
      const views = result<readonly { plugin: string; version: string; status: string }[]>(await app.send(request("state")));
      assert.deepEqual(views.filter(view => view.plugin === sender).map(view => [view.version, view.status]), [["1.0.0", "running"]]);
      held.end("ok");
      const finished = await app.send(request("finish", { call: begun.call }));
      outstanding = undefined;
      assert.ok(finished.ok || finished.error?.code === "timeout", JSON.stringify(finished.error));
    } finally {
      held?.end();
      try {
        if (outstanding !== undefined) result(await app.send(request("finish", { call: outstanding })));
        await app.end();
      } catch (error) { process.stderr.write(String(error) + "\n"); }
    }
  });
});

interface KitAnswer {
  readonly ok: boolean;
  readonly problems: readonly { readonly code: string; readonly at: string; readonly message: string; readonly fix: string }[];
  readonly warnings: readonly { readonly code: string; readonly at: string }[];
  readonly file?: string;
}

/** The check or pack command of the Kit installed beside the author project. */
function kit(folder: string, command: "check" | "pack", args: readonly string[]): KitAnswer {
  const cli = join(folder, "node_modules/@extension-foundation/kit/dist/cli.js");
  try {
    return JSON.parse(execFileSync(process.execPath, [cli, command, "--trust-project", "--json", ...args],
      { cwd: folder, encoding: "utf8" })) as KitAnswer;
  } catch (error) {
    const stdout = (error as { readonly stdout?: string }).stdout ?? "";
    if (stdout.trim() === "") throw error;
    return JSON.parse(stdout) as KitAnswer;
  }
}

test("D6 the installed author check compares the project with the released archive and the Host migrates the data", () => withData(async data => {
  const released = archive(counter, "1.0.0");
  const v2 = installation.extra.find(item => item.id === counter && item.manifest.version === "2.0.0");
  assert.ok(v2 !== undefined);
  const folder = v2.source;
  const statePath = join(folder, "state.ts");
  const stepPath = join(folder, "step.ts");
  const packagePath = join(folder, "package.json");
  const state = await readFile(statePath, "utf8");
  const step = await readFile(stepPath, "utf8");
  const manifest = await readFile(packagePath, "utf8");
  const scratch = await mkdtemp(join(tmpdir(), "ef-author-"));
  let damagedVersion = "";
  try {
    const clean = kit(folder, "check", ["--against", released]);
    assert.equal(clean.ok, true);
    assert.deepEqual(clean.problems, []);
    assert.deepEqual(clean.warnings, []);

    const without = state.replace(', steps: { amount: () => import("./step") }', "");
    assert.notEqual(without, state);
    await writeFile(statePath, without);
    const missing = kit(folder, "check", ["--against", released]);
    assert.equal(missing.ok, false);
    assert.deepEqual(missing.problems.map(({ code, at }) => [code, at]), [["state-needs-step", "/state/ivy/counter/value"]]);
    assert.match(missing.problems[0]?.fix ?? "", /defineStep|Value\.Create/u);
    const alone = kit(folder, "check", []);
    assert.equal(alone.ok, true, "without --against the check makes no claim about released data");
    assert.deepEqual(alone.problems, []);
    const other = kit(folder, "check", ["--against", archive(sender, "1.0.0")]);
    assert.deepEqual(other.problems.map(({ code }) => code), ["other-plugin"]);
    const damaged = join(scratch, "damaged.tgz");
    await writeFile(damaged, "not an archive");
    assert.deepEqual(kit(folder, "check", ["--against", damaged]).problems.map(({ code }) => code), ["bad-archive"]);
    await writeFile(statePath, state);
    assert.equal(kit(folder, "check", ["--against", released]).ok, true);

    const oneWay = step.replace("down: current => ({ count: current.amount })", 'down: "not-possible"');
    assert.notEqual(oneWay, step);
    await writeFile(stepPath, oneWay);
    await writeFile(packagePath, JSON.stringify({ ...(JSON.parse(manifest) as object), version: "2.0.2" }));
    const out = join(scratch, "packed");
    await mkdir(out, { recursive: true });
    const packed = kit(folder, "pack", ["--out", out]);
    assert.equal(packed.ok, true, JSON.stringify(packed.problems));
    damagedVersion = packed.file ?? "";
    assert.notEqual(damagedVersion, "");
  } finally {
    await writeFile(statePath, state);
    await writeFile(stepPath, step);
    await writeFile(packagePath, manifest);
  }

  // Untouched: the one-way step is not needed; the earlier value returns from the retained set.
  const first = conversation(data);
  try {
    assert.equal(result<{ status: string }>(await sendReviewed(first, reviewedInstall("file:" + archive(counter, "1.0.0")))).status, "selected");
    assert.deepEqual(result(await first.send(request("call", { operation: counter + "/write", input: { value: 7 } }))), { value: 7 });
  } finally { await first.end(); }
  const before = await slot(data, counter);
  const second = conversation(data);
  try {
    const shown = result<{ preview: string; update: { data: { set: string; steps: readonly { name: string; oneWay?: true }[] } } }>(
      await second.send(request("preview", { source: "file:" + damagedVersion })));
    assert.equal(shown.update.data.set, "copy");
    assert.deepEqual(shown.update.data.steps.map(step => step.name), ["amount"]);
    assert.equal(result<{ status: string }>(await second.send(request("update", { preview: shown.preview }))).status, "selected");
  } finally { await second.end(); }
  const updated = await slot(data, counter);
  assert.notEqual(updated.data, before.data);
  const third = conversation(data);
  try {
    const shown = result<{ preview: string; choices: readonly string[]; rollback: { oneWay: readonly { state: string; name: string }[] } }>(
      await third.send(request("previewRollback", { plugin: counter })));
    assert.deepEqual(shown.rollback.oneWay, []);
    assert.ok(shown.choices.includes("keep"));
    assert.equal(result<{ status: string }>(await third.send(request("rollback", { preview: shown.preview, data: "keep" }))).status, "selected");
    assert.deepEqual(result(await third.send(request("call", { operation: counter + "/read", input: {} }))), { value: 7, format: "count" });
  } finally { await third.end(); }
  const rolledBack = await slot(data, counter);
  const restored = (await stateRows(data, counter, "ivy/counter/value")).find(row => row.set === rolledBack.data);
  assert.deepEqual(restored, { set: rolledBack.data, value: { count: 7 }, madeFrom: updated.data });
  await rm(scratch, { recursive: true, force: true });
}));

test("D6 a record written after a one-way step refuses keep and the earlier snapshot still returns", () => withData(async data => {
  const scratch = await mkdtemp(join(tmpdir(), "ef-author-"));
  const v2 = installation.extra.find(item => item.id === counter && item.manifest.version === "2.0.0");
  assert.ok(v2 !== undefined);
  const folder = v2.source;
  const stepPath = join(folder, "step.ts");
  const packagePath = join(folder, "package.json");
  const step = await readFile(stepPath, "utf8");
  const manifest = await readFile(packagePath, "utf8");
  let oneWayVersion = "";
  try {
    await writeFile(stepPath, step.replace("down: current => ({ count: current.amount })", 'down: "not-possible"'));
    await writeFile(packagePath, JSON.stringify({ ...(JSON.parse(manifest) as object), version: "2.0.2" }));
    const out = join(scratch, "packed");
    await mkdir(out, { recursive: true });
    const packed = kit(folder, "pack", ["--out", out]);
    assert.equal(packed.ok, true, JSON.stringify(packed.problems));
    oneWayVersion = packed.file ?? "";
    assert.notEqual(oneWayVersion, "");
  } finally {
    await writeFile(stepPath, step);
    await writeFile(packagePath, manifest);
  }
  try {
    const first = conversation(data);
    try {
      assert.equal(result<{ status: string }>(await sendReviewed(first, reviewedInstall("file:" + archive(counter, "1.0.0")))).status, "selected");
      assert.deepEqual(result(await first.send(request("call", { operation: counter + "/write", input: { value: 7 } }))), { value: 7 });
    } finally { await first.end(); }
    const second = conversation(data);
    try {
      const shown = result<{ preview: string }>(await second.send(request("preview", { source: "file:" + oneWayVersion })));
      assert.equal(result<{ status: string }>(await second.send(request("update", { preview: shown.preview }))).status, "selected");
      assert.deepEqual(result(await second.send(request("call", { operation: counter + "/write", input: { value: 11 } }))), { value: 11 });
    } finally { await second.end(); }
    const third = conversation(data);
    try {
      const shown = result<{ preview: string; choices: readonly string[]; rollback: { oneWay: readonly { state: string; name: string }[] } }>(
        await third.send(request("previewRollback", { plugin: counter })));
      assert.deepEqual(shown.rollback.oneWay, [{ state: "ivy/counter/value", name: "amount" }]);
      assert.deepEqual(shown.choices, ["before-update"]);
      assert.deepEqual(result(await third.send(request("call", { operation: counter + "/read", input: {} }))), { value: 11, format: "amount" });
      const refused = await third.send(request("rollback", { preview: shown.preview, data: "keep" }));
      assert.equal(refused.ok, false);
      assert.equal(refused.error?.code, "review-mismatch");
      assert.equal(result<{ status: string }>(await third.send(request("rollback", { preview: shown.preview, data: "before-update" }))).status, "selected");
      assert.deepEqual(result(await third.send(request("call", { operation: counter + "/read", input: {} }))), { value: 7, format: "count" });
    } finally { await third.end(); }
  } finally {
    await rm(scratch, { recursive: true, force: true });
  }
}));

test("I7 an in-flight call of a removed plugin cannot write its kept data", async () => {
  let held: ServerResponse | undefined;
  let settled = false;
  const server = await serve((url, response) => {
    if (url === "/hang") {
      held = response;
      response.once("finish", () => { settled = true; });
      response.once("close", () => { settled = true; });
    } else response.end("ok");
  });
  await withData(async data => {
    const app = conversation(data, { NODE_EXTRA_CA_CERTS: certificate, NOTES_ALLOW: server.origin });
    let outstanding: number | undefined;
    let keptSet = "";
    try {
      assert.equal(result<{ status: string }>(await sendReviewed(app, reviewedInstall("file:" + archive(sender, "1.0.0")))).status, "selected");
      result(await app.send(request("saveSettings", { plugin: sender, values: { url: server.origin, key: "s3cret" }, shown: { key: [server.origin] } })));
      result(await app.send(request("allow", { plugin: sender, grants: [{ contribution: sender + "/deliver", target: "host/http.request", object: "every", lasts: "always" }] })));
      assert.deepEqual(result(await app.send(request("call", { operation: sender + "/send", input: { text: "first" } }))), { status: 200 });
      assert.deepEqual(result(await app.send(request("call", { operation: sender + "/read-sent", input: {} }))), { value: "first" });
      const begun = result<{ call: number }>(await app.send(request("begin", { operation: sender + "/send", input: { text: "hang" } })));
      outstanding = begun.call;
      await server.received(2);
      const shown = result<{ preview: string; operation: string; choices: readonly string[] }>(
        await app.send(request("previewRemoval", { plugin: sender })));
      assert.ok(shown.choices.includes("keep"));
      const removed = result<{ operation: string; status?: string }>(await app.send(request("remove", { preview: shown.preview, choice: "keep" })));
      assert.equal(removed.operation, shown.operation);
      assert.equal(result<readonly { plugin: string }[]>(await app.send(request("state"))).some(view => view.plugin === sender), false);
      held.end("ok");
      const finished = await app.send(request("finish", { call: begun.call }));
      outstanding = undefined;
      assert.equal(finished.ok, false, JSON.stringify(finished));
    } finally {
      held?.end();
      try {
        if (outstanding !== undefined) result(await app.send(request("finish", { call: outstanding })));
        await app.end();
      } catch (error) { process.stderr.write(String(error) + "\n"); }
    }
    const rows = await stateRows(data, sender, "dave/sender/sent");
    keptSet = rows.at(0)?.set ?? "";
    assert.notEqual(keptSet, "", "the kept data set of the removed plugin must remain");
    assert.deepEqual(rows.find(row => row.set === keptSet), { set: keptSet, value: "first" });
  });
});
