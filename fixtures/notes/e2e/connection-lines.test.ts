import assert from "node:assert/strict";
import test from "node:test";
import { Writable } from "node:stream";
import type { AssetDelivery, Connection } from "@extension-foundation/host";
import { HostError } from "@extension-foundation/host";
import { connectionLines } from "../src/connections.ts";
import { connectionOutput } from "../src/connection-output.ts";
import { relayChildFrame } from "../desktop/child-frame.ts";

const receipt = (claim: string) => ({ claim, size: 1, fileDigest: "sha256:" + "0".repeat(64) });
const testClaimScope = { packageDigest: "sha256:" + "0".repeat(64), contribution: "hana/desk/page", view: 0, part: "web" } as const;

test("claim issue is retained as cleanup debt across disconnect", async () => {
  const entered = Promise.withResolvers<void>();
  const issued = Promise.withResolvers<ReturnType<typeof receipt>>();
  const cancelled = Promise.withResolvers<string>();
  const output: object[] = [];
  const bridge = connectionLines({ by: { kind: "person", id: "local" }, send: message => { output.push(message); },
    assets: { forAttachment: () => ({ acquire: () => undefined, onRetired: () => () => {} }),
      write: async message => { output.push(message); } },
    claims: { scope: testClaimScope, forAttachment: () => ({ onRetired: () => () => {} }) },
    area: { connect: async (_by, _send, policy) => {
      policy?.claims?.({ issue: () => { entered.resolve(); return issued.promise; },
        consume: async () => {}, ack: () => {}, stop: claim => { cancelled.resolve(claim); } });
      return { receive: () => {}, close: async () => {} };
    } },
  });
  await bridge.receive('{"kind":"connect","connection":1}');
  await bridge.receive(JSON.stringify({ kind: "claim-issue", connection: 1, request: 1,
    from: { reference: "source" }, view: 0, part: "web" }));
  await entered.promise;
  await bridge.receive('{"kind":"disconnect","connection":1}');
  assert.equal((await bridge.close()).settled, false);
  issued.resolve(receipt("claim"));
  assert.equal(await cancelled.promise, "claim");
  await new Promise<void>(resolve => { setImmediate(resolve); });
  assert.equal((await bridge.close()).settled, true);
  assert.equal(output.some(message => "kind" in message && message.kind === "claim-issued"), false);
});

test("a late claim ACK reaches retained custody after disconnect", async () => {
  const entered = Promise.withResolvers<void>();
  const acked = Promise.withResolvers<void>();
  const done = Promise.withResolvers<void>();
  const bridge = connectionLines({ by: { kind: "person", id: "local" }, send: () => {},
    assets: { forAttachment: () => ({ acquire: () => undefined, onRetired: () => () => {} }), write: async () => {} },
    claims: { scope: testClaimScope, forAttachment: () => ({ onRetired: () => () => {} }) },
    area: { connect: async (_by, _send, policy) => {
      policy?.claims?.({ issue: async () => receipt("claim"), consume: async (_claim, writer) => {
        await writer.sendFrame('{"kind":"asset-frame","id":1,"offset":0}'); entered.resolve();
        await acked.promise; done.resolve();
      }, ack: (claim, offset) => { assert.equal(claim, "claim"); assert.equal(offset, 0); acked.resolve(); }, stop: () => {} });
      return { receive: () => {}, close: () => done.promise };
    } },
  });
  await bridge.receive('{"kind":"connect","connection":1}');
  await bridge.receive('{"kind":"claim-consume","connection":1,"claim":"claim"}');
  await entered.promise;
  await bridge.receive('{"kind":"disconnect","connection":1}');
  await bridge.receive('{"kind":"claim-ack","connection":1,"claim":"claim","offset":0}');
  await done.promise;
  await new Promise<void>(resolve => { setImmediate(resolve); });
  assert.equal((await bridge.close()).settled, true);
});

test("claim request IDs are never reused within an attachment", async () => {
  const delivered = Promise.withResolvers<void>();
  const refused = Promise.withResolvers<void>();
  let issues = 0;
  const bridge = connectionLines({ by: { kind: "person", id: "local" }, send: () => {},
    assets: { forAttachment: () => ({ acquire: () => undefined, onRetired: () => () => {} }), write: async message => {
      if ("kind" in message && message.kind === "claim-issued") delivered.resolve();
      if ("kind" in message && message.kind === "claim-refused") {
        assert.ok("code" in message && message.code === "unavailable"); refused.resolve();
      }
    } },
    claims: { scope: testClaimScope, forAttachment: () => ({ onRetired: () => () => {} }) },
    area: { connect: async (_by, _send, policy) => {
      policy?.claims?.({ issue: async () => { issues += 1; return receipt("claim"); }, consume: async () => {}, ack: () => {}, stop: () => {} });
      return { receive: () => {}, close: async () => {} };
    } },
  });
  await bridge.receive('{"kind":"connect","connection":1}');
  const request = JSON.stringify({ kind: "claim-issue", connection: 1, request: 1,
    from: { reference: "source" }, view: 0, part: "web" });
  await bridge.receive(request); await delivered.promise;
  await bridge.receive(request); await refused.promise;
  assert.equal(issues, 1);
  await bridge.receive('{"kind":"disconnect","connection":1}');
  await new Promise<void>(resolve => { setImmediate(resolve); });
  assert.equal((await bridge.close()).settled, true);
});

test("a documented claim denial preserves after-grant", async () => {
  const result = Promise.withResolvers<object>();
  const bridge = connectionLines({ by: { kind: "person", id: "local" }, send: () => {},
    assets: { forAttachment: () => ({ acquire: () => undefined, onRetired: () => () => {} }), write: async message => { result.resolve(message); } },
    claims: { scope: testClaimScope, forAttachment: () => ({ onRetired: () => () => {} }) },
    area: { connect: async (_by, _send, policy) => {
      policy?.claims?.({ issue: async () => { throw new HostError("denied", undefined, "denied", "after-grant"); },
        consume: async () => {}, ack: () => {}, stop: () => {} });
      return { receive: () => {}, close: async () => {} };
    } },
  });
  await bridge.receive('{"kind":"connect","connection":1}');
  await bridge.receive(JSON.stringify({ kind: "claim-issue", connection: 1, request: 1,
    from: { reference: "source" }, view: 0, part: "web" }));
  assert.deepEqual(await result.promise, { kind: "claim-refused", connection: 1, request: 1, code: "denied", retry: "after-grant" });
  await bridge.receive('{"kind":"disconnect","connection":1}');
  await new Promise<void>(resolve => { setImmediate(resolve); });
  assert.equal((await bridge.close()).settled, true);
});

test("blocked claim writes bound refusal work and fence only that attachment", async () => {
  const allEntered = Promise.withResolvers<void>();
  const release = Promise.withResolvers<void>();
  const output: object[] = [];
  let entered = 0, issued = 0, stopped = 0;
  const bridge = connectionLines({ by: { kind: "person", id: "local" }, send: message => { output.push(message); },
    assets: { forAttachment: () => ({ acquire: () => undefined, onRetired: () => () => {} }), write: async () => {
      entered += 1; if (entered === 32) allEntered.resolve(); await release.promise;
    } },
    claims: { scope: testClaimScope, forAttachment: () => ({ onRetired: () => () => {} }) },
    area: { connect: async (_by, _send, policy) => {
      policy?.claims?.({ issue: async () => receipt(`claim-${++issued}`), consume: async () => {}, ack: () => {}, stop: () => { stopped += 1; } });
      return { receive: () => {}, close: async () => {} };
    } },
  });
  await bridge.receive('{"kind":"connect","connection":1}');
  for (let request = 1; request <= 32; request += 1) await bridge.receive(JSON.stringify({ kind: "claim-issue", connection: 1,
    request, from: { reference: "source" }, view: 0, part: "web" }));
  await allEntered.promise;
  for (let request = 33; request <= 40; request += 1) await bridge.receive(JSON.stringify({ kind: "claim-issue", connection: 1,
    request, from: { reference: "source" }, view: 0, part: "web" }));
  assert.equal(entered, 32);
  assert.equal(output.filter(message => "kind" in message && message.kind === "closed").length, 1);
  assert.equal((await bridge.close()).settled, false);
  release.resolve();
  await new Promise<void>(resolve => { setImmediate(resolve); });
  assert.equal(stopped, 32);
  assert.equal((await bridge.close()).settled, true);
});

test("claim cleanup failure remains debt after disconnect", async () => {
  const entered = Promise.withResolvers<void>();
  const pending = Promise.withResolvers<void>();
  const bridge = connectionLines({ by: { kind: "person", id: "local" }, send: () => {},
    assets: { forAttachment: () => ({ acquire: () => undefined, onRetired: () => () => {} }), write: async () => {} },
    claims: { scope: testClaimScope, forAttachment: () => ({ onRetired: () => () => {} }) },
    area: { connect: async (_by, _send, policy) => {
      policy?.claims?.({ issue: async () => receipt("claim"), consume: () => { entered.resolve(); return pending.promise; }, ack: () => {}, stop: () => {} });
      return { receive: () => {}, close: async () => {} };
    } },
  });
  await bridge.receive('{"kind":"connect","connection":1}');
  await bridge.receive('{"kind":"claim-consume","connection":1,"claim":"claim"}');
  await entered.promise;
  await bridge.receive('{"kind":"disconnect","connection":1}');
  pending.reject(new HostError("connection-cleanup-pending", undefined, "connection-cleanup-pending", "later"));
  await new Promise<void>(resolve => { setImmediate(resolve); });
  const report = await bridge.close();
  assert.equal(report.settled, false);
  assert.equal(report.debts[0]?.phase, "failed");
});

test("a live claim cleanup error fences the attachment and remains debt", async () => {
  const failed = Promise.withResolvers<void>();
  const output: object[] = [];
  const bridge = connectionLines({ by: { kind: "person", id: "local" }, send: message => { output.push(message); },
    assets: { forAttachment: () => ({ acquire: () => undefined, onRetired: () => () => {} }), write: async () => {} },
    claims: { scope: testClaimScope, forAttachment: () => ({ onRetired: () => () => {} }) },
    area: { connect: async (_by, _send, policy) => {
      policy?.claims?.({ issue: async () => receipt("claim"), consume: async () => {
        failed.resolve(); throw new HostError("connection-cleanup-pending", undefined, "connection-cleanup-pending", "later");
      }, ack: () => {}, stop: () => {} });
      return { receive: () => {}, close: async () => {} };
    } },
  });
  await bridge.receive('{"kind":"connect","connection":1}');
  await bridge.receive('{"kind":"claim-consume","connection":1,"claim":"claim"}');
  await failed.promise;
  await new Promise<void>(resolve => { setImmediate(resolve); });
  assert.equal(output.filter(message => "kind" in message && message.kind === "closed").length, 1);
  const report = await bridge.close();
  assert.equal(report.settled, false);
  assert.equal(report.debts[0]?.phase, "failed");
});

for (const disconnected of [false, true]) {
  test(`claim writer HostError remains debt ${disconnected ? "after disconnect" : "while live"}`, async () => {
    const entered = Promise.withResolvers<void>();
    const pending = Promise.withResolvers<void>();
    const output: object[] = [];
    const bridge = connectionLines({ by: { kind: "person", id: "local" }, send: message => { output.push(message); },
      assets: { forAttachment: () => ({ acquire: () => undefined, onRetired: () => () => {} }), write: () => { entered.resolve(); return pending.promise; } },
      claims: { scope: testClaimScope, forAttachment: () => ({ onRetired: () => () => {} }) },
      area: { connect: async (_by, _send, policy) => {
        policy?.claims?.({ issue: async () => receipt("claim"), consume: (_claim, writer) => writer.sendFrame('{"kind":"asset-frame","id":1,"offset":0}'),
          ack: () => {}, stop: () => {} });
        return { receive: () => {}, close: async () => {} };
      } },
    });
    await bridge.receive('{"kind":"connect","connection":1}');
    await bridge.receive('{"kind":"claim-consume","connection":1,"claim":"claim"}');
    await entered.promise;
    if (disconnected) await bridge.receive('{"kind":"disconnect","connection":1}');
    pending.reject(new HostError("unavailable", undefined, "unavailable", "never"));
    await new Promise<void>(resolve => { setImmediate(resolve); });
    const report = await bridge.close();
    assert.equal(report.settled, false);
    assert.equal(report.debts[0]?.phase, "failed");
    assert.equal(output.some(message => "kind" in message && message.kind === "claim-failed"), false);
  });
}

test("global close does not invent an ACK or release unsettled claim work", async () => {
  const entered = Promise.withResolvers<void>();
  const pending = Promise.withResolvers<void>();
  let acknowledgements = 0;
  const bridge = connectionLines({ by: { kind: "person", id: "local" }, send: () => {},
    assets: { forAttachment: () => ({ acquire: () => undefined, onRetired: () => () => {} }), write: async () => {} },
    claims: { scope: testClaimScope, forAttachment: () => ({ onRetired: () => () => {} }) },
    area: { connect: async (_by, _send, policy) => {
      policy?.claims?.({ issue: async () => receipt("claim"), consume: () => { entered.resolve(); return pending.promise; },
        ack: () => { acknowledgements += 1; }, stop: () => {} });
      return { receive: () => {}, close: async () => {} };
    } },
  });
  await bridge.receive('{"kind":"connect","connection":1}');
  await bridge.receive('{"kind":"claim-consume","connection":1,"claim":"claim"}');
  await entered.promise;
  assert.equal((await bridge.close()).settled, false);
  await bridge.receive('{"kind":"claim-ack","connection":1,"claim":"claim","offset":0}');
  assert.equal(acknowledgements, 0);
  assert.equal((await bridge.close()).settled, false);
  pending.resolve();
  await new Promise<void>(resolve => { setImmediate(resolve); });
  assert.equal((await bridge.close()).settled, true);
});

test("a pending connection close retries the same owner after claim settlement", async () => {
  const entered = Promise.withResolvers<void>();
  const pending = Promise.withResolvers<void>();
  let settled = false, closes = 0;
  const bridge = connectionLines({ by: { kind: "person", id: "local" }, send: () => {},
    assets: { forAttachment: () => ({ acquire: () => undefined, onRetired: () => () => {} }), write: async () => {} },
    claims: { scope: testClaimScope, forAttachment: () => ({ onRetired: () => () => {} }) },
    area: { connect: async (_by, _send, policy) => {
      policy?.claims?.({ issue: async () => receipt("claim"), consume: async () => { entered.resolve(); await pending.promise; },
        ack: () => {}, stop: () => {} });
      return { receive: () => {}, close: async () => {
        closes += 1;
        if (!settled) throw new HostError("connection-cleanup-pending");
      } };
    } },
  });
  await bridge.receive('{"kind":"connect","connection":1}');
  await bridge.receive('{"kind":"claim-consume","connection":1,"claim":"claim"}');
  await entered.promise;
  await bridge.receive('{"kind":"disconnect","connection":1}');
  await new Promise<void>(resolve => { setImmediate(resolve); });
  assert.equal((await bridge.close()).settled, false);
  settled = true; pending.resolve();
  await new Promise<void>(resolve => { setImmediate(resolve); });
  await bridge.close();
  await new Promise<void>(resolve => { setImmediate(resolve); });
  assert.equal((await bridge.close()).settled, true);
  assert.ok(closes >= 2);
});

test("unused claim stop reports revocation through the settled child writer", async () => {
  const entered = Promise.withResolvers<void>();
  const release = Promise.withResolvers<void>();
  let stopped = 0;
  const output: object[] = [];
  const bridge = connectionLines({ by: { kind: "person", id: "local" }, send: () => {},
    assets: { forAttachment: () => ({ acquire: () => undefined, onRetired: () => () => {} }), write: async message => {
      output.push(message); entered.resolve(); await release.promise;
    } },
    claims: { scope: testClaimScope, forAttachment: () => ({ onRetired: () => () => {} }) },
    area: { connect: async (_by, _send, policy) => {
      policy?.claims?.({ issue: async () => receipt("claim"), consume: async () => {}, ack: () => {}, stop: () => { stopped += 1; } });
      return { receive: () => {}, close: async () => {} };
    } },
  });
  await bridge.receive('{"kind":"connect","connection":1}');
  await bridge.receive('{"kind":"claim-stop","connection":1,"claim":"claim"}');
  await entered.promise;
  assert.equal(stopped, 1);
  assert.deepEqual(output, [{ kind: "claim-stopped", connection: 1, claim: "claim" }]);
  assert.equal((await bridge.close()).settled, false);
  release.resolve();
  await new Promise<void>(resolve => { setImmediate(resolve); });
  assert.equal((await bridge.close()).settled, true);
});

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
      return settled ? Promise.resolve() : Promise.reject(new HostError("connection-cleanup-pending", undefined, "connection-cleanup-pending", "later"));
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


test("settled asset output retains local custody through write and routes the existing ACK", async () => {
  const entered = Promise.withResolvers<void>();
  let complete: ((error?: Error | null) => void) | undefined;
  const lines: string[] = [];
  const stream = new Writable({ write(chunk, _encoding, callback) {
    lines.push(String(chunk));
    if (lines.length === 2) { complete = callback; entered.resolve(); } else callback();
  } });
  const output = connectionOutput(stream, () => { assert.fail("unexpected output failure"); });
  const incoming: string[] = [];
  const holder: { asset?: AssetDelivery } = {};
  let closed = 0;
  const retirement = new Set<() => void>();
  const bridge = connectionLines({ by: { kind: "person", id: "local" }, send: output.send,
    assets: { forAttachment: () => ({ acquire: () => undefined, onRetired: listener => {
      retirement.add(listener); return () => { retirement.delete(listener); };
    } }), write: output.settled },
    area: { connect: async (_by, _send, policy) => {
      if (policy?.assets !== undefined) holder.asset = policy.assets;
      return { receive: text => { incoming.push(text); }, close: async () => { closed++; } };
    } },
  });
  await bridge.receive('{"kind":"connect","connection":1}');
  const asset = holder.asset;
  assert.ok(asset);
  const sent = asset.sendFrame('{"kind":"asset-frame","id":5,"offset":0}');
  let settled = false;
  void sent.then(() => { settled = true; }, () => { settled = true; });
  await entered.promise;
  const routed: string[] = [];
  relayChildFrame(lines[1]!, (id, text) => { if (id === 1 && text !== undefined) routed.push(text); });
  assert.deepEqual(routed, ['{"kind":"asset-frame","id":5,"offset":0}']);
  await bridge.receive(JSON.stringify({ kind: "message", connection: 1, text: '{"kind":"asset-ack","id":5,"offset":0}' }));
  assert.deepEqual(incoming, ['{"kind":"asset-ack","id":5,"offset":0}']);
  assert.equal(settled, false);
  await bridge.receive('{"kind":"disconnect","connection":1}');
  complete?.();
  await assert.rejects(sent, /connection-unavailable/u);
  assert.equal(closed, 1);
  await assert.rejects(asset.sendFrame("late"), /connection-unavailable/u);
  assert.equal(lines.length, 2);
  // No retirement is invented from disconnect or the local write callback.
  let retired = false;
  const unsubscribe = asset.onRetired(() => { retired = true; });
  assert.equal(retired, false);
  for (const listener of retirement) listener();
  assert.equal(retired, true);
  unsubscribe();
  await bridge.close(); output.close(); stream.destroy();
});

test("a writable error rejects the asset and retires its attachment", async () => {
  const failed = Promise.withResolvers<Error>();
  let calls = 0, closed = 0;
  const stream = new Writable({ write(_chunk, _encoding, callback) {
    if (++calls === 1) callback(); else callback(new Error("write-failed"));
  } });
  const output = connectionOutput(stream, error => { failed.resolve(error); });
  const holder: { asset?: AssetDelivery } = {};
  const bridge = connectionLines({ by: { kind: "person", id: "local" }, send: output.send,
    assets: { forAttachment: () => ({ acquire: () => undefined, onRetired: () => () => {} }), write: output.settled },
    area: { connect: async (_by, _send, policy) => {
      if (policy?.assets !== undefined) holder.asset = policy.assets;
      return { receive: () => {}, close: async () => { closed++; } };
    } },
  });
  await bridge.receive('{"kind":"connect","connection":1}');
  const asset = holder.asset;
  assert.ok(asset);
  await assert.rejects(asset.sendFrame("frame"), /write-failed/u);
  assert.match((await failed.promise).message, /write-failed/u);
  assert.equal(closed, 1);
  await assert.rejects(asset.sendFrame("late"), /connection-unavailable/u);
  await bridge.close(); output.close(); stream.destroy();
});

test("a closed writable refuses new frames but waits for the held write callback", async () => {
  const entered = Promise.withResolvers<void>();
  const stopped = Promise.withResolvers<Error>();
  let complete: ((error?: Error | null) => void) | undefined;
  const stream = new Writable({ write(_chunk, _encoding, callback) { complete = callback; entered.resolve(); } });
  const output = connectionOutput(stream, error => { stopped.resolve(error); });
  let settlements = 0;
  const frame = output.settled({ kind: "message", connection: 1, text: "frame" });
  void frame.then(() => { settlements++; }, () => { settlements++; });
  await entered.promise;
  stream.destroy();
  assert.match((await stopped.promise).message, /connection-output-closed/u);
  assert.equal(settlements, 0);
  await assert.rejects(output.settled({ kind: "message", connection: 1, text: "later" }), /connection-output-closed/u);
  assert.equal(settlements, 0);
  complete?.();
  await assert.rejects(frame, /connection-output-closed/u);
  output.close();
  assert.equal(settlements, 1);
});

test("a finished writable rejects later frames", async () => {
  const stopped = Promise.withResolvers<Error>();
  const stream = new Writable({ write(_chunk, _encoding, callback) { callback(); } });
  const output = connectionOutput(stream, error => { stopped.resolve(error); });
  stream.end();
  assert.match((await stopped.promise).message, /connection-output-finished/u);
  await assert.rejects(output.settled({ kind: "message", connection: 1, text: "late" }), /connection-output-finished/u);
  output.close(); stream.destroy();
});
