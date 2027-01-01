import assert from "node:assert/strict";
import test from "node:test";
import { draftMemory } from "../../plugins/hana-desk/draft-memory.ts";

const offer = [{ field: "/text", match: "authorized-same-identity" }];

test("retiring a confirmed edit allows a fresh value after reopen", () => {
  const memory = draftMemory();
  const sent = memory.remember("panel:p1", offer[0]!.match, "saved edit");
  assert.equal(memory.restore("panel:p1", offer), "saved edit");
  memory.forget("panel:p1", sent);
  const freshSnapshot = { text: "newer server value" };
  assert.equal(memory.restore("panel:p1", offer) ?? freshSnapshot.text, "newer server value");
});

test("a delayed save cannot discard a later edit, including the same text", () => {
  const memory = draftMemory();
  const sent = memory.remember("panel:p1", offer[0]!.match, "first");
  const newer = memory.remember("panel:p1", offer[0]!.match, "first");
  assert.notEqual(sent, newer);
  memory.forget("panel:p1", sent);
  assert.equal(memory.restore("panel:p1", offer), "first");
  assert.equal(memory.revision("panel:p1", offer[0]!.match), newer);
  memory.forget("panel:p1", newer);
  assert.equal(memory.restore("panel:p1", offer), undefined);
});
