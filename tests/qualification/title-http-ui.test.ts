import assert from "node:assert/strict";
import test from "node:test";
import { readTitleAuthoringHttpText } from "../../fixtures/composed-review-consumer/qualification/title-authoring-http.ts";

test("title HTTP preserves split UTF-8 and enforces bytes before accepting a chunk", async () => {
  const encoded = Buffer.from('{"title":"界😀"}');
  async function* fragmented() { for (const byte of encoded) yield Uint8Array.of(byte); }
  assert.equal(await readTitleAuthoringHttpText(fragmented(), encoded.length), encoded.toString("utf8"));
  let closed = false;
  async function* overflow() {
    try { yield Buffer.alloc(4); yield Buffer.alloc(2); assert.fail("Read beyond first overflowing chunk"); }
    finally { closed = true; }
  }
  await assert.rejects(readTitleAuthoringHttpText(overflow(), 5), /title-http-byte-budget/);
  assert.equal(closed, true, "Overflow cancels the source stream");
  async function* malformed() { yield Uint8Array.of(0xff); }
  await assert.rejects(readTitleAuthoringHttpText(malformed(), 1), TypeError);
});
