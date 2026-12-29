import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { ClaimError, createClaimBroker } from "../desktop/claim-broker.ts";

const limits = { maxTransfers: 1, budgetBytes: 32 * 1_048_576, chargeBytes: 32 * 1_048_576, parserBytes: 16 * 1_048_576 };
const from = { reference: "source" };

test("claim response uses verified frames and retains process quota after Response", async () => {
  const commands: object[] = [];
  const ack = Promise.withResolvers<void>();
  const broker = createClaimBroker(limits, command => {
    commands.push(command);
    if ("kind" in command && command.kind === "claim-ack") ack.resolve();
    return true;
  });
  const pending = broker.open(1, from, 0);
  assert.throws(() => broker.open(2, from, 0), (error: unknown) => error instanceof ClaimError && error.code === "limited" && error.retry === "later");
  broker.message({ kind: "claim-issued", connection: 1, request: 1, claim: "host-claim" });
  const url = await pending.url;
  assert.match(url, /^notes:\/\/app\/modules\/[0-9a-f-]+\.js$/u);
  const response = broker.read(1, url);
  assert.ok(response !== undefined);
  assert.equal(broker.read(1, url), undefined);
  const data = Buffer.from("export default 1");
  const digest = "sha256:" + createHash("sha256").update(data).digest("hex");
  broker.message({ kind: "claim-frame", connection: 1, claim: "host-claim", text: JSON.stringify({ kind: "asset-frame",
    id: 1, offset: 0, total: data.length, digest, data: data.toString("base64") }) });
  await ack.promise;
  assert.ok(commands.some(command => "kind" in command && command.kind === "claim-ack" && "offset" in command && command.offset === 0));
  broker.message({ kind: "claim-frame", connection: 1, claim: "host-claim", text: '{"kind":"asset-complete","id":1}' });
  assert.equal(await (await response).text(), "export default 1");
  pending.close(); broker.disconnect(1);
  assert.deepEqual(broker.usage(), { held: limits.chargeBytes, retained: 1 });
});

test("an unused URL stays charged until the child confirms stop", async () => {
  const commands: object[] = [];
  const broker = createClaimBroker(limits, command => { commands.push(command); return true; });
  const pending = broker.open(1, from, 0);
  broker.message({ kind: "claim-issued", connection: 1, request: 1, claim: "host-claim" });
  await pending.url;
  pending.close();
  assert.ok(commands.some(command => "kind" in command && command.kind === "claim-stop"));
  assert.equal(broker.usage().held, limits.chargeBytes);
  broker.message({ kind: "claim-stopped", connection: 1, claim: "host-claim" });
  assert.equal(broker.usage().held, 0);
});
