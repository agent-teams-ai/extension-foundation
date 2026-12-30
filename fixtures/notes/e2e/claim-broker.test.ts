import assert from "node:assert/strict";
import { createHash, webcrypto } from "node:crypto";
import { test } from "node:test";
import { ClaimError, createClaimBroker } from "../desktop/claim-broker.ts";

const limits = { maxTransfers: 1, budgetBytes: 32 * 1_048_576, chargeBytes: 32 * 1_048_576, parserBytes: 16 * 1_048_576 };
const from = { reference: "source" };
const data = Buffer.from("export default 1");
const digest = "sha256:" + createHash("sha256").update(data).digest("hex");
const receipt = { size: data.length, fileDigest: digest };

test("claim response uses verified frames and retains process quota after Response", async () => {
  const commands: object[] = [];
  const ack = Promise.withResolvers<void>();
  const broker = createClaimBroker(limits, command => {
    commands.push(command);
    if ("kind" in command && command.kind === "claim-ack") ack.resolve();
    return true;
  }, webcrypto.subtle);
  const pending = broker.open(1, from, 0);
  assert.throws(() => broker.open(2, from, 0), (error: unknown) => error instanceof ClaimError && error.code === "limited" && error.retry === "later");
  broker.message({ kind: "claim-issued", connection: 1, request: 1, claim: "host-claim", ...receipt });
  const url = await pending.url;
  assert.match(url, /^notes:\/\/app\/modules\/[0-9a-f-]+\.js$/u);
  const response = broker.read(1, url);
  assert.ok(response !== undefined);
  assert.equal(broker.read(1, url), undefined);
  broker.message({ kind: "claim-frame", connection: 1, claim: "host-claim", text: JSON.stringify({ kind: "asset-frame",
    id: 1, offset: 0, total: data.length, digest, data: data.toString("base64") }) });
  await ack.promise;
  assert.ok(commands.some(command => "kind" in command && command.kind === "claim-ack" && "offset" in command && command.offset === 0));
  broker.message({ kind: "claim-frame", connection: 1, claim: "host-claim", text: '{"kind":"asset-complete","id":1}' });
  assert.equal(await (await response).text(), "export default 1");
  pending.close(); broker.disconnect(1);
  assert.deepEqual(broker.usage(), { held: limits.chargeBytes - limits.parserBytes, retained: 1 });
});

test("an unused URL stays charged until the child confirms stop", async () => {
  const commands: object[] = [];
  const broker = createClaimBroker(limits, command => { commands.push(command); return true; }, webcrypto.subtle);
  const pending = broker.open(1, from, 0);
  broker.message({ kind: "claim-issued", connection: 1, request: 1, claim: "host-claim", ...receipt });
  await pending.url;
  pending.close();
  assert.ok(commands.some(command => "kind" in command && command.kind === "claim-stop"));
  assert.ok(broker.usage().held > limits.chargeBytes - limits.parserBytes);
  assert.ok(broker.usage().held <= limits.chargeBytes);
  broker.message({ kind: "claim-stopped", connection: 1, claim: "host-claim" });
  assert.equal(broker.usage().held, 0);
});

test("receipt admission rejects before consume and keeps its slot until child stop", async () => {
  const commands: object[] = [];
  const broker = createClaimBroker({ ...limits, budgetBytes: 1 }, command => { commands.push(command); return true; }, webcrypto.subtle);
  const pending = broker.open(1, from, 0);
  const refused = assert.rejects(pending.url, (error: unknown) => error instanceof ClaimError && error.code === "limited");
  broker.message({ kind: "claim-issued", connection: 1, request: 1, claim: "host-claim", ...receipt });
  await refused;
  assert.equal(commands.some(command => "kind" in command && command.kind === "claim-consume"), false);
  assert.ok(commands.some(command => "kind" in command && command.kind === "claim-stop"));
  assert.equal(broker.pending(), 1);
  broker.message({ kind: "claim-stopped", connection: 1, claim: "host-claim" });
  assert.equal(broker.pending(), 0);
  assert.equal(broker.usage().held, 0);
});

test("drain keeps the writer until a held digest ACK and terminal settle", async () => {
  const digestGate = Promise.withResolvers<ArrayBuffer>();
  const ack = Promise.withResolvers<void>();
  const commands: object[] = [];
  const broker = createClaimBroker(limits, command => {
    commands.push(command);
    if ("kind" in command && command.kind === "claim-ack") ack.resolve();
    return true;
  }, { digest: () => digestGate.promise });
  const pending = broker.open(1, from, 0);
  broker.message({ kind: "claim-issued", connection: 1, request: 1, claim: "host-claim", ...receipt });
  const url = await pending.url;
  const response = broker.read(1, url);
  assert.ok(response !== undefined);
  void response.catch(() => {});
  const actual = await webcrypto.subtle.digest("SHA-256", Uint8Array.from(data));
  broker.message({ kind: "claim-frame", connection: 1, claim: "host-claim", text: JSON.stringify({ kind: "asset-frame",
    id: 1, offset: 0, total: data.length, digest, data: data.toString("base64") }) });
  let finished = false;
  const draining = broker.drain().then(() => { finished = true; });
  await Promise.resolve();
  assert.equal(finished, false);
  assert.equal(commands.some(command => "kind" in command && command.kind === "claim-ack"), false);
  digestGate.resolve(actual); await ack.promise;
  assert.equal(finished, false);
  broker.message({ kind: "claim-failed", connection: 1, claim: "host-claim", code: "unavailable", retry: "later" });
  await draining;
  assert.equal(broker.pending(), 0);
  assert.equal(broker.usage().held, 0);
});
