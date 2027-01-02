import assert from "node:assert/strict";
import test from "node:test";
import type { Area, Capabilities, ConnectionDisplayPolicy } from "@extension-foundation/host";
import { connectionLines } from "../src/connections.ts";
import { Value } from "typebox/value";
import { transportRequest } from "../desktop/transport-request.ts";
import { c33NestedPlace, c33TestProject } from "./c33-electron-wiring.ts";

const by = { kind: "person", id: "local" } as const;
const target = "test/projects.readHistory";
const grant = new AbortController();
const project = c33TestProject({
  capabilities: (base: Capabilities) => base,
  admit: (candidate, subject) => candidate === "P7" && subject.kind === "person" && subject.id === by.id
    ? { signal: grant.signal, current: () => !grant.signal.aborted, onRevoked: () => {} } : undefined,
  place: () => ({ target: "acme/projects/tabs" }), contribution: "bob/history/tab", readTarget: target,
});

test("trusted project selection reaches the same attachment and preserves its claim", async () => {
  const opened = Promise.withResolvers<ConnectionDisplayPolicy | undefined>();
  const frames: object[] = [];
  const area: Pick<Area, "connect"> = { connect: async (_subject, _send, policy) => {
    opened.resolve(policy);
    return { receive: () => {}, close: async () => {} };
  } };
  const bridge = connectionLines({ area, by, projectOpening: project.opening, send: (frame) => { frames.push(frame); },
    assets: { forAttachment: () => ({ acquire: () => undefined, onRetired: () => () => {} }), write: async () => {} },
    claims: { scope: { packageDigest: `sha256:${"1".repeat(64)}`, contribution: "bob/history/tab", view: 0, part: "web" },
      forAttachment: () => ({ onRetired: () => () => {} }) },
  });
  await bridge.receive('{"kind":"connect","connection":1,"project":"P7"}');
  const policy = await opened.promise;
  assert.deepEqual(policy?.openInstance?.input, { projectId: "P7" });
  assert.equal(policy?.openInstance?.target, target);
  assert.equal(policy?.claimScope?.contribution, "bob/history/tab");
  assert.equal(typeof policy?.assets?.acquire, "function");
  await new Promise<void>(resolve => { setImmediate(resolve); });
  assert.ok(frames.some(frame => "kind" in frame && frame.kind === "connected"));
  await bridge.receive('{"kind":"disconnect","connection":1}');
  await new Promise<void>(resolve => { setImmediate(resolve); });
  assert.equal((await bridge.close()).settled, true);
});

test("an unadmitted project cannot open a Host connection", async () => {
  let calls = 0;
  const sent: object[] = [];
  const bridge = connectionLines({ by, projectOpening: project.opening, send: frame => { sent.push(frame); },
    area: { connect: async () => { calls++; throw new Error("must not open"); } } });
  await bridge.receive('{"kind":"connect","connection":1,"project":"P8"}');
  assert.equal(calls, 0);
  assert.deepEqual(sent, [{ kind: "closed", connection: 1 }]);
  assert.equal((await bridge.close()).settled, true);
});

test("nested installed Place uses the checked point once and denies a foreign point", () => {
  const nested = c33NestedPlace({ target: "bob/history/entry-panels" });
  let links = 0;
  const element = nested({ point: { add: undefined, link: () => ({ target: ++links === 1 ? "bob/history/entry-panels" : "foreign/plugin/point" }) }, input: {} });
  assert.equal(links, 1);
  assert.deepEqual(element.props.point.link(undefined), { target: "bob/history/entry-panels" });
  assert.throws(() => nested({ point: { add: undefined, link: () => ({ target: "foreign/plugin/point" }) }, input: {} }), /c33-foreign-nested-point/);
});


test("configured selection refuses an omitted native project before Host admission", async () => {
  let calls = 0;
  const sent: object[] = [];
  const bridge = connectionLines({ by, projectOpening: project.opening, send: frame => { sent.push(frame); },
    area: { connect: async () => { calls++; throw new Error("must not open"); } } });
  await bridge.receive('{"kind":"connect","connection":1}');
  assert.equal(calls, 0);
  assert.deepEqual(sent, [{ kind: "closed", connection: 1 }]);
  assert.equal((await bridge.close()).settled, true);
});

test("the granted authority retains its owner receiver", () => {
  class Authority {
    readonly #abort = new AbortController();
    #revocations = 0;
    get signal() { return this.#abort.signal; }
    current() { return !this.#abort.signal.aborted; }
    onRevoked() { this.#revocations++; }
    count() { return this.#revocations; }
  }
  const authority = new Authority();
  const controlled = c33TestProject({ capabilities: (base) => base, admit: () => authority,
    place: () => ({ target: "acme/projects/tabs" }), contribution: "bob/history/tab", readTarget: target });
  const opening = controlled.opening("P7", by);
  assert.ok(opening);
  assert.equal(opening.current(), true);
  opening.onRevoked();
  assert.equal(authority.count(), 1);
});


test("renderer cannot choose a project in its transport open request", () => {
  assert.equal(Value.Check(transportRequest, { kind: "open", session: 1 }), true);
  assert.equal(Value.Check(transportRequest, { kind: "open", session: 1, project: "P7" }), false);
});
