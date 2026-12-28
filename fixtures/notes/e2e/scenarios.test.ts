import { reviewedInstall, reviewedSession, sendReviewed, type ReviewedStep } from "./reviewed.ts";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, readdirSync, readFileSync, realpathSync, statSync, symlinkSync, writeFileSync }
  from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { applicationCapabilities } from "../src/app.ts";
import { notesIn } from "../src/db/notes.ts";
import { closeDatabase, openDatabase } from "../src/db/orm.ts";
import { pluginStorage } from "../src/db/plugin-storage.ts";
import { grants } from "./grants.ts";
import { conversation, installation, installOnce, lines, request, result, session, withData,
  type Reply, type Request } from "./process.ts";

installOnce();

const pluginIds = ["acme/projects", "bob/history", "carol/rules"];
const archiveOf = (plugin: string): string => {
  const built = installation.plugins.find(one => one.id === plugin);
  assert.ok(built !== undefined, plugin);
  return built.archive;
};
const install = (plugin: string): ReviewedStep => reviewedInstall("file:" + archiveOf(plugin));
const createTask = "acme/projects/create-task";
const call = (title: string): Request =>
  request("call", { operation: createTask, input: { projectId: "p1", title } });
const items = (place: string): Request => request("items", { place });

interface Item { readonly id: string; readonly contribution: string; readonly fields: { readonly title?: string } }
interface View {
  readonly plugin: string;
  readonly revision: number;
  readonly enabled: boolean;
  readonly status: string;
  readonly because?: { readonly reason: string; readonly plugin: string };
}

test("the three plugins build into archives from installed packages", () => {
  assert.deepEqual(installation.plugins.map(plugin => plugin.id), pluginIds);
  const contributions = installation.plugins.map(({ manifest }) => manifest.contributes.map(one => one.id));
  assert.deepEqual(contributions, [
    ["acme/projects/main", "acme/projects/overview"],
    ["bob/history/refresh", "bob/history/tab"],
    ["carol/rules/count", "carol/rules/local", "carol/rules/prefix", "carol/rules/risk", "carol/rules/shorter",
      "carol/rules/title"],
  ]);
  const requires = installation.plugins.map(({ manifest }) => manifest.requires.map(one => one.plugin));
  assert.deepEqual(requires, [[], ["acme/projects"], ["acme/projects", "bob/history"]]);
  for (const { archive, manifest } of installation.plugins) {
    assert.equal(manifest.version, "1.0.0");
    assert.ok(statSync(archive).size > 0, archive);
  }
});

test("the application capabilities answer from the project list and store issues as notes", () => withData(async data => {
  const orm = await openDatabase(data);
  try {
    const capabilities = applicationCapabilities(notesIn(orm));
    assert.deepEqual(capabilities.list().map(one => [one.id, one.effect]),
      [["app/projects.read", "read"], ["app/issues.create", "send"]]);
    for (const { contract } of capabilities.list()) assert.match(contract, /^sha256:[0-9a-f]{64}$/u);
    const origin = { activity: "a", subject: { kind: "person", id: "local" } as const,
      signal: new AbortController().signal, area: "notes", limits: [] };
    assert.deepEqual(await capabilities.run("app/projects.read", { id: "p1" }, origin), { name: "First" });
    await assert.rejects(capabilities.run("app/projects.read", { id: "p1", extra: "unreviewed" }, origin),
      { name: "TypeError", message: "invalid input" });
    const issue = await capabilities.run("app/issues.create", { project: "p1", title: "abcd" }, origin);
    assert.deepEqual(await notesIn(orm).list(), [{ ...(issue as object), project: "p1", title: "abcd", text: "" }]);
    await assert.rejects(capabilities.run("app/projects.read", { id: "p2" }, origin));
    await assert.rejects(capabilities.run("app/issues.create", { project: "p1" }, origin));
  } finally {
    await closeDatabase(orm);
  }
}));

test("scenario 1: a note is still there in a new process", () => withData(data => {
  const added = { project: "p1", title: "abc", text: "body" };
  const [add] = session(data, request("note.add", added), request("close"));
  const { id } = result<{ id: string }>(add);
  const [list] = session(data, request("note.list"));
  assert.deepEqual(list?.result, [{ id, ...added }]);
}));

test("preview opens each of the three archives and says what is missing", () => withData(data => {
  const replies = session(data, ...pluginIds.map(plugin => request("preview", { source: "file:" + archiveOf(plugin) })));
  const previews = replies.map(reply => result<{ manifest: unknown; missing: { id: string; reason: string }[] }>(reply));
  assert.deepEqual(previews.map(preview => preview.manifest), installation.plugins.map(plugin => plugin.manifest));
  assert.deepEqual(previews.map(preview => preview.missing.map(one => [one.id, one.reason])),
    [[], [["acme/projects", "absent"]], [["acme/projects", "absent"], ["bob/history", "absent"]]]);
}));

test("an application compiles the Host types without Effect installed", () => withData(consumer => {
  const modules = join(consumer, "node_modules");
  const installed = (name: string): string => realpathSync(join(installation.app, "node_modules", name));
  const host = installed("@extension-foundation/host");
  mkdirSync(join(modules, "@extension-foundation/host"), { recursive: true });
  cpSync(join(host, "dist"), join(modules, "@extension-foundation/host/dist"), { recursive: true });
  cpSync(join(host, "package.json"), join(modules, "@extension-foundation/host/package.json"));
  // `core` and the schema library it types with, as the Host installs them; no `effect`.
  const core = realpathSync(join(host, "..", "core"));
  symlinkSync(core, join(modules, "@extension-foundation/core"), "junction");
  symlinkSync(realpathSync(join(core, "..", "..", "typebox")), join(modules, "typebox"), "junction");
  writeFileSync(join(consumer, "package.json"), JSON.stringify({ type: "module" }));
  writeFileSync(join(consumer, "use.ts"),
    "import type { Host, HostOptions } from \"@extension-foundation/host\";\n" +
    "import type { PluginClient, Transport } from \"@extension-foundation/host/client\";\n" +
    "export type Used = readonly [Host, HostOptions, PluginClient, Transport];\n");
  const compiled = spawnSync(process.execPath, [join(installation.app, "node_modules/typescript/bin/tsc"),
    "--strict", "--noEmit", "--target", "ES2024", "--lib", "ES2024,DOM", "--module", "NodeNext", "--types", "",
    "--preserveSymlinks", "--skipLibCheck", "false", "--explainFiles", "--pretty", "false", "use.ts"],
    { cwd: consumer, encoding: "utf8", timeout: 120_000 });
  assert.equal(compiled.status, 0, compiled.stdout + compiled.stderr);
  assert.doesNotMatch(compiled.stdout, /node_modules\/(\.pnpm\/)?effect/u);
}));

test("a refused line is answered and the process goes on", () => withData(data => {
  const one = (id: number, cmd: string, args: object = {}) => JSON.stringify({ id, cmd, args });
  const replies = lines(data, [
    "not json", JSON.stringify({ cmd: "note.list", args: {} }), one(1, "note.add", { project: "p1" }),
    one(2, "unknown"), one(3, "preview", { source: "x" }), one(4, "note.list"),
  ]);
  assert.deepEqual(replies.map(reply => [reply.id, reply.ok, reply.error?.code]), [
    [null, false, "bad-request"], [null, false, "bad-request"], [1, false, "bad-request"],
    [2, false, "bad-request"], [3, false, "unknown-source"], [4, true, undefined],
  ]);
}));

test("scenario 2: the install order changes nothing", async () => {
  const orders = [pluginIds, ["carol/rules", "bob/history", "acme/projects"],
    ["bob/history", "carol/rules", "acme/projects"]];
  const observed: unknown[] = [];
  for (const order of orders) {
    await withData(async data => {
      const replies = await reviewedSession(data, ...order.map(install), ...grants, items("acme/projects/tabs"),
        items("bob/history/entry-panels"), ...pluginIds.map(plugin => request("explain", { plugin })), call("abcd"));
      const answers = replies.slice(order.length + grants.length).map(reply => result<unknown>(reply));
      observed.push(JSON.parse(JSON.stringify(answers, (key, value: unknown) => key === "id" &&
        typeof value === "string" && !value.includes("/") ? "note" : value)));
    });
  }
  assert.deepEqual(observed[1], observed[0]);
  assert.deepEqual(observed[2], observed[0]);
});

/** The value of `carol/rules/last-task`, read through the storage port. */
async function lastTask(data: string): Promise<unknown> {
  const orm = await openDatabase(data);
  try {
    const rows = await pluginStorage(orm).list("state", { from: "", to: "\u{10ffff}" });
    const row = rows.find(one => decodeURIComponent(one.key).includes("carol/rules/last-task"));
    return (row?.value as { readonly value?: unknown } | undefined)?.value;
  } finally {
    await closeDatabase(orm);
  }
}

/**
 * The state after scenario 3: all installed, one task before the choice and one after it. An observer
 * runs after its call is answered. Verify its durable value only after the actual owner has drained and closed.
 */
async function scenarioThree(data: string): Promise<readonly Reply[]> {
  const app = conversation(data);
  const replies: Reply[] = [];
  try {
    for (const one of [...pluginIds.map(install), ...grants, call("a".repeat(40)), call("abcd"), items("acme/projects/tabs"),
      items("bob/history/entry-panels"), request("choose", { target: createTask, contribution: "carol/rules/local" }),
      call("abcd"), request("note.list")]) {
      replies.push(await sendReviewed(app, one));
    }
    const closed = result<{ complete: boolean; settled: boolean }>(await app.send(request("close")));
    assert.equal(closed.complete, true);
    assert.equal(closed.settled, true);
  } finally { await app.end(); }
  // BEGIN EXCLUSIVE remains enforced: the read gets its own profile only after
  // the Node Host exits, never alongside a live writer or by bypassing its lock.
  assert.equal(await lastTask(data), "local-1", "the final observation must be durable after successful close");
  return replies;
}

test("scenario 3: the chain changes, checks, wraps, replaces and observes", () => withData(async data => {
  const [refused, first, tabs, panels, chosen, local, notes] = (await scenarioThree(data)).slice(pluginIds.length + grants.length);
  assert.equal(refused?.error?.code, "failed");
  assert.match(refused?.error?.message ?? "", /The title is too long/u);
  assert.deepEqual(refused?.error?.detail,
    { reason: "refused", refusals: [{ contribution: "carol/rules/title", text: "The title is too long" }] });
  const { title } = result<{ id: string; title: string }>(first);
  assert.equal(title, "[Team] abcd");
  assert.deepEqual(result<Item[]>(tabs).map(one => [one.id, one.fields.title]),
    [["acme/projects/overview", "Overview"], ["bob/history/tab", "Log"]]);
  assert.deepEqual(result<Item[]>(panels).map(one => [one.id, one.fields.title]), [["carol/rules/risk", "Risk"]]);
  result(chosen);
  assert.deepEqual(result(local), { id: "local-1", title: "[Team] abcd" });
  assert.deepEqual(result<{ title: string }[]>(notes).map(note => note.title), ["[Team] abcd"]);
  assert.equal(await lastTask(data), "local-1");
}));

test("scenario 4: a new process has the same state, choice and flags", () => withData(async data => {
  await scenarioThree(data);
  const [state] = session(data, request("state"));
  assert.deepEqual(result<View[]>(state).map(view => [view.plugin, view.enabled, view.status]),
    pluginIds.map(plugin => [plugin, true, "running"]));
  // Read before the next call, which writes the same value again.
  assert.equal(await lastTask(data), "local-1");
  const [answer] = session(data, call("abcd"));
  assert.deepEqual(result(answer), { id: "local-1", title: "[Team] abcd" });
}));

test("scenario 5: disabling the middle plugin switches off exactly its dependants", () => withData(async data => {
  const [before] = (await reviewedSession(data, ...pluginIds.map(install), request("state"))).slice(pluginIds.length);
  const history = result<View[]>(before).find(view => view.plugin === "bob/history");
  assert.ok(history !== undefined);
  const [, state, tabs] = session(data, request("disable", { plugin: history.plugin, revision: history.revision }),
    request("state"), items("acme/projects/tabs"));
  const views = result<View[]>(state);
  const because = { reason: "disabled", plugin: "bob/history" };
  assert.deepEqual(views.map(view => [view.plugin, view.status, view.because]), [
    ["acme/projects", "running", undefined], ["bob/history", "disabled", because], ["carol/rules", "waiting", because],
  ]);
  assert.deepEqual(result<Item[]>(tabs).map(one => one.id), ["acme/projects/overview"]);
  const revision = views.find(view => view.plugin === "bob/history")?.revision;
  const [, again] = session(data, request("enable", { plugin: "bob/history", revision }), request("state"));
  assert.deepEqual(result<View[]>(again).map(view => view.status), ["running", "running", "running"]);
}));

test("scenario 6: a killed installation is complete or absent", async () => {
  for (const moment of ["before:put", "after:put", "before:save", "after:save"]) {
    let kills = 0;
    for (let count = 1, killed = true; killed; count += 1) {
      await withData(async data => {
        const app = conversation(data, { NOTES_KILL: moment + ":" + count });
        let failure: unknown;
        try {
          const installed = await sendReviewed(app, install("acme/projects"));
          assert.equal(result<{ status: string }>(installed).status, "selected");
          await app.end();
        } catch (error) { failure = error; await app.end().catch(() => {}); }
        const run = await app.exited;
        // Windows has no signals: a process that kills itself ends with status 1.
        killed = run.signal === "SIGKILL" || (process.platform === "win32" && run.code === 1);
        if (killed) kills += 1;
        else { assert.equal(run.code, 0); if (failure !== undefined) throw failure; }
        const [state] = session(data, request("state"));
        const views = result<View[]>(state).map(view => [view.plugin, view.status]);
        if (views.length > 0 || !killed) assert.deepEqual(views, [["acme/projects", "running"]]);
      });
    }
    assert.ok(kills > 0, "no process was killed " + moment);
  }
});

test("scenario 7: close leaves no debt and the process ends by itself", () => withData(async data => {
  const replies = await reviewedSession(data, ...pluginIds.map(install), ...grants, call("abcd"), request("close"));
  const report = result<{ complete: boolean; debts: unknown }>(replies.at(-1));
  assert.equal(report.complete, true);
  assert.deepEqual(report.debts, []);
  const source = join(installation.app, "src");
  for (const file of readdirSync(source, { recursive: true, encoding: "utf8" })) {
    if (file.endsWith(".ts")) assert.doesNotMatch(readFileSync(join(source, file), "utf8"), /process\.exit\(/u, file);
  }
}));
