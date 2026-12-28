import { reviewedInstall, reviewedSession } from "./reviewed.ts";
import assert from "node:assert/strict";
import { test } from "node:test";
import { Secret } from "../src/db/entities.ts";
import { closeDatabase, openDatabase } from "../src/db/orm.ts";
import { secretStore } from "../src/db/secrets.ts";
import { certificate, serve } from "./network.ts";
import { conversation, encoded, installation, installOnce, request, result, session, start, withData } from "./process.ts";

installOnce();

const save = (token: string, origin: string) => request("saveSettings", {
  plugin: "dave/sender", values: { key: token }, shown: { key: [origin] },
});

const installSender = async (data: string, origin: string): Promise<void> => {
  const sender = installation.extra.find(plugin => plugin.id === "dave/sender" && plugin.manifest.version === "1.0.0");
  assert.ok(sender !== undefined);
  const replies = await reviewedSession(data,
    reviewedInstall("file:" + sender.archive),
    request("saveSettings", { plugin: "dave/sender", values: { url: origin, key: "old-private" },
      shown: { key: [origin] } }));
  for (const reply of replies) result(reply);
};

async function inspect(data: string) {
  const orm = await openDatabase(data);
  try {
    const rows = await orm.em.fork().find(Secret, {});
    const vault = secretStore(orm, data);
    const values = await Promise.all(rows.map(row => vault.get(row.ref)));
    return { active: values.filter(value => value !== undefined), fences: rows.filter(row => row.value === "").length };
  } finally {
    await closeDatabase(orm);
  }
}

for (const point of ["after:save:1", "before:save:2", "after:save:2"] as const) {
  test(`installed settings recover after process death at ${point}`, () => withData(async data => {
    const server = await serve();
    await installSender(data, server.origin);
    const killed = start(data, encoded([save("new-private", server.origin)]).join("\n") + "\n", { NOTES_KILL: point });
    assert.ok(killed.signal === "SIGKILL" || (process.platform === "win32" && killed.status === 1), killed.stderr);
    const before = await inspect(data);
    // A kill before publication retains the usable old binding; it does not claim that the new put failed.
    assert.ok(before.active.includes("old-private"));
    const replies = session(data,
      request("saveSettings", { plugin: "dave/sender", values: { url: server.origin } }));
    for (const reply of replies) result(reply);
    const recovered = await inspect(data);
    assert.deepEqual(recovered.active, [point === "after:save:2" ? "new-private" : "old-private"]);
    assert.equal(recovered.fences, point === "after:save:2" ? 0 : 1);
    result(session(data, save("final-private", server.origin))[0]);
    const rotated = await inspect(data);
    assert.deepEqual(rotated.active, ["final-private"]);
    // Ordinary acknowledged rotation physically purges old rows; only the interrupted put needs an opaque fence.
    assert.equal(rotated.fences, recovered.fences);
    const app = conversation(data, { NODE_EXTRA_CA_CERTS: certificate, NOTES_ALLOW: server.origin });
    try {
      result(await app.send(request("allow", { plugin: "dave/sender", grants: [{ contribution: "dave/sender/deliver",
        target: "host/http.request", object: "every", lasts: "always" }] })));
      result(await app.send(request("call", { operation: "dave/sender/send", input: { text: "recovered" } })));
    } finally {
      await app.send(request("close"));
      await app.end();
    }
    assert.deepEqual(server.seen, [{ url: "/recovered", authorization: "Bearer final-private" }]);
  }));
}

test("SQLite retirement fences late puts across reopen, including an empty secret value", () => withData(async data => {
  let orm = await openDatabase(data);
  try {
    const vault = secretStore(orm, data);
    await vault.put("empty", "");
    assert.equal(await vault.get("empty"), "");
    await Promise.all([vault.put("racing", "private"), vault.remove("racing")]);
    await vault.remove("not-started");
    assert.equal(await vault.get("racing"), undefined);
    await vault.remove("empty", "settled");
    assert.equal(await orm.em.fork().count(Secret, { ref: "empty" }), 0);
  } finally {
    await closeDatabase(orm);
  }
  orm = await openDatabase(data);
  try {
    const vault = secretStore(orm, data);
    await vault.put("racing", "late-private");
    await vault.put("not-started", "later-private");
    await vault.remove("racing");
    assert.equal(await vault.get("racing"), undefined);
    assert.equal(await vault.get("not-started"), undefined);
    const rows = await orm.em.fork().find(Secret, {});
    assert.deepEqual(rows.map(row => row.value), ["", ""]);
  } finally {
    await closeDatabase(orm);
  }
}));


test("vault I/O settles before the shared database profile closes and stale adapters stay closed", () => withData(async data => {
  let orm = await openDatabase(data);
  const stale = secretStore(orm, data);
  const writing = stale.put("admitted", "private");
  const closing = closeDatabase(orm);
  assert.throws(() => stale.put("late", "refused"), /database writer is not open/u);
  await writing;
  await closing;
  orm = await openDatabase(data);
  try {
    const current = secretStore(orm, data);
    assert.equal(await current.get("admitted"), "private");
    assert.equal(await current.get("late"), undefined);
    assert.throws(() => stale.remove("admitted"), /database writer is not open/u);
    await orm.em.fork().upsert(Secret, { ref: "corrupt", value: "invalid" });
    await assert.rejects(current.get("corrupt"));
  } finally {
    await closeDatabase(orm);
  }
  orm = await openDatabase(data);
  try {
    const current = secretStore(orm, data);
    await current.put("after-error", "usable");
    assert.equal(await current.get("after-error"), "usable");
  } finally {
    await closeDatabase(orm);
  }
}));
