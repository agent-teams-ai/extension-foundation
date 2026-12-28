import assert from "node:assert/strict";
import test from "node:test";
import type { Connection } from "@extension-foundation/host";
import { connectionLines } from "../src/connections.ts";

test("Node binds each page to its application actor and closes once before late delivery", async () => {
  const messages: object[] = [];
  const received: string[] = [];
  let closes = 0;
  let deliver: ((text: string) => void) | undefined;
  const display = { ordinaryDraftFields: [{ plugin: "hana/desk", state: "hana/desk/draft", field: "/text" }] };
  const bridge = connectionLines({ by: { kind: "person", id: "local" }, send: message => { messages.push(message); }, area: {
    connect: async (by, send, policy) => {
      assert.deepEqual(by, { kind: "person", id: "local" });
      assert.equal(policy, display);
      deliver = send;
      return { receive: text => { received.push(text); }, close: async () => { closes += 1; } };
    },
  }, display });
  await assert.rejects(bridge.receive(JSON.stringify({ kind: "connect", connection: 1, by: { kind: "person", id: "other" } })), /bad-connection-message/u);
  await bridge.receive('{"kind":"connect","connection":1}');
  await bridge.receive('{"kind":"message","connection":1,"text":"hello"}');
  assert.deepEqual(received, ["hello"]);
  deliver?.("allowed");
  const close = bridge.close();
  deliver?.("late");
  await close;
  assert.equal(closes, 1);
  assert.deepEqual(messages, [{ kind: "connected", connection: 1 }, { kind: "message", connection: 1, text: "allowed" }]);
  await bridge.receive('{"kind":"connect","connection":2}');
  assert.equal(messages.length, 2);
});

test("disconnect revokes an opening ID, drops its queued frames and closes the late handle once", async () => {
  const pending = Promise.withResolvers<Connection>();
  const enteredClose = Promise.withResolvers<void>();
  const release = Promise.withResolvers<void>();
  let closes = 0;
  const messages: object[] = [];
  const bridge = connectionLines({ by: { kind: "person", id: "local" }, send: message => { messages.push(message); },
    area: { connect: () => pending.promise },
  });
  await bridge.receive('{"kind":"connect","connection":1}');
  await bridge.receive('{"kind":"message","connection":1,"text":"queued"}');
  await bridge.receive('{"kind":"disconnect","connection":1}');
  await bridge.receive('{"kind":"disconnect","connection":1}');
  assert.equal((await bridge.close()).settled, false);
  pending.resolve({ receive: () => { assert.fail("revoked queued input delivered"); }, close: () => {
    closes += 1; enteredClose.resolve(); return release.promise;
  } });
  await enteredClose.promise;
  assert.equal((await bridge.close()).settled, false);
  assert.equal(closes, 1);
  assert.deepEqual(messages, []);
  release.resolve(); await release.promise;
  assert.equal((await bridge.close()).settled, true);
});

test("closing while authentication is pending retains and closes its actual result", async () => {
  const pending = Promise.withResolvers<Connection>();
  const entered = Promise.withResolvers<void>();
  let closes = 0;
  let sent = 0;
  const bridge = connectionLines({ by: { kind: "person", id: "local" }, send: () => { sent += 1; }, area: {
    connect: () => { entered.resolve(); return pending.promise; },
  } });
  const opening = bridge.receive('{"kind":"connect","connection":1}');
  await entered.promise;
  const closing = bridge.close();
  assert.equal((await closing).settled, false);
  pending.resolve({ receive: () => { assert.fail("closed attachment admitted a frame"); }, close: async () => { closes += 1; } });
  await Promise.all([opening, closing]);
  await pending.promise;
  // The late handle's own close is observed separately below.
  await bridge.close();
  assert.equal(closes, 1);
  assert.equal(sent, 0);
});

test("re-observing bounded cleanup releases Notes custody only after the same owner settles", async () => {
  let settled = false;
  let disposers = 0;
  let invoked = false;
  const bridge = connectionLines({ by: { kind: "person", id: "local" }, send: () => {}, area: {
    connect: async () => ({ receive: () => {}, close: () => {
      if (!invoked) { invoked = true; disposers += 1; }
      return settled ? Promise.resolve() : Promise.reject(new Error("connection-cleanup-pending"));
    } }),
  } });
  await bridge.receive('{"kind":"connect","connection":1}');
  assert.equal((await bridge.close()).settled, false);
  settled = true;
  await bridge.close();
  assert.equal((await bridge.close()).settled, true);
  assert.equal(disposers, 1);
});

test("application data follows the captured actor, is immutable on publication and stops at disconnect", async () => {
  const messages: object[] = [];
  const bridge = connectionLines({ by: { kind: "person", id: "local" }, send: value => messages.push(value), area: {
    connect: async () => ({ receive: () => {}, close: async () => {} }),
  } });
  const items = [{ id: "n", project: "p1", title: "Original", text: "" }];
  bridge.publish({ kind: "notes", items });
  items[0]!.title = "Changed after publication";
  await bridge.receive('{"kind":"connect","connection":1}');
  assert.deepEqual(messages.at(-1), { kind: "message", connection: 1,
    text: JSON.stringify({ kind: "application", value: { kind: "notes", items: [{ id: "n", project: "p1", title: "Original", text: "" }] } }),
  });
  const count = messages.length;
  bridge.publish({ kind: "notification", title: "Other person" }, "other");
  assert.equal(messages.length, count);
  bridge.publish({ kind: "notes", items: [{ ...items[0]!, text: "x".repeat(1048577) }] });
  assert.deepEqual(messages.at(-1), { kind: "message", connection: 1, text: '{"kind":"application","value":{"kind":"notes-limited"}}' });
  await bridge.receive('{"kind":"disconnect","connection":1}');
  const disconnected = messages.length;
  bridge.publish({ kind: "notification", title: "Late" }, "local");
  assert.equal(messages.length, disconnected);
  await bridge.close();
  assert.equal((await bridge.close()).settled, true);
});
