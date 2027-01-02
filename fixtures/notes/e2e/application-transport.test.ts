import assert from "node:assert/strict";
import test from "node:test";
import type { Transport } from "@extension-foundation/host/client";
import type { PageData } from "../src/page-data.ts";
import { applicationTransport } from "../desktop/application-transport.ts";

test("application snapshots are validated separately and V1 frames retain their exact bytes", () => {
  let incoming: Parameters<Transport["open"]>[0] | undefined;
  const application: (PageData | undefined)[] = [];
  const protocol: string[] = [];
  let closes = 0;
  const transport = applicationTransport({ open: on => {
    incoming = on;
    return { send: () => {}, close: () => { closes += 1; } };
  } }, value => application.push(value));
  const connection = transport.open({ message: text => protocol.push(text), closed: () => {} });
  incoming?.message('{ "kind": "ready" }');
  incoming?.message('bad json');
  incoming?.message(JSON.stringify({ kind: "application", value: { kind: "notes", items: [{ id: "n", title: "T", project: "p1", text: "body" }] } }));
  incoming?.message(JSON.stringify({ kind: "application", value: { kind: "notes", items: [{ id: 1 }] } }));
  incoming?.message(JSON.stringify({ kind: "application", value: { kind: "notification", title: "T", open: { target: 7 } } }));
  incoming?.message('{"kind":"application","value":{"kind":"notification","title":"T","open":{"target":"hana/desk/pages","input":1e309}}}');
  incoming?.message(JSON.stringify({ kind: "application", value: { kind: "notification", title: "T", open: { target: "hana/desk/pages", input: { projectId: "p1" } } } }));
  assert.deepEqual(protocol, ['{ "kind": "ready" }', "bad json"]);
  assert.deepEqual(application, [
    { kind: "notes", items: [{ id: "n", title: "T", project: "p1", text: "body" }] },
    { kind: "notification", title: "T", open: { target: "hana/desk/pages", input: { projectId: "p1" } } },
  ]);
  connection.close();
  incoming?.message('{"kind":"ready"}');
  incoming?.message('{"kind":"application","value":{"kind":"notes-limited"}}');
  incoming?.closed();
  assert.equal(closes, 1);
  assert.equal(application.at(-1), undefined);
  assert.equal(application.length, 3);
  assert.equal(protocol.length, 2);
});

test("a throwing transport closer still revokes application delivery without hiding the failure", () => {
  let incoming: Parameters<Transport["open"]>[0] | undefined;
  const values: (PageData | undefined)[] = [];
  const wrapped = applicationTransport({ open: on => {
    incoming = on;
    return { send: () => {}, close: () => { throw new Error("physical-close-failed"); } };
  } }, value => values.push(value));
  const connection = wrapped.open({ message: () => assert.fail("revoked protocol delivery"), closed: () => {} });
  assert.throws(connection.close, /physical-close-failed/u);
  incoming?.message('{"kind":"application","value":{"kind":"notes-limited"}}');
  assert.deepEqual(values, [undefined]);
});
