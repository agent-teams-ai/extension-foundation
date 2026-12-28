import assert from "node:assert/strict";
import test from "node:test";
import type { ViewSnapshot } from "@extension-foundation/core";
import { draftMatch, draftSave } from "@hana/desk/draft-save";

test("Save stays disabled and its handler writes nothing before a fresh authorized frame", async () => {
  let frame: ViewSnapshot<{ text: string }> = { value: { text: "" } };
  const writes: string[] = [];
  const write = async (text: string): Promise<void> => { writes.push(text); };
  const early = draftSave(() => frame, draftMatch(frame), undefined, write);
  assert.equal(early.disabled, true);
  assert.equal(await early.press(), false);
  frame = { value: { text: "Durable draft" }, drafts: [{ field: "/text", match: "authorized" }] };
  assert.equal(await early.press(), false);
  assert.deepEqual(writes, []);
  const ready = draftSave(() => frame, draftMatch(frame), undefined, write);
  assert.equal(ready.disabled, false);
  assert.equal(await ready.press(), true);
  assert.deepEqual(writes, ["Durable draft"]);
  assert.equal(await draftSave(() => frame, draftMatch(frame), "User edit", write).press(), true);
  assert.deepEqual(writes, ["Durable draft", "User edit"]);
});

test("a stale rendered Save cannot write after refusal, mismatch or closed context", async () => {
  let frame: ViewSnapshot<{ text: string }> = { value: { text: "Durable" }, drafts: [{ field: "/text", match: "old" }] };
  let writes = 0;
  const stale = draftSave(() => frame, draftMatch(frame), "Old edit", async () => { writes += 1; });
  frame = { value: { text: "" }, drafts: [] };
  assert.equal(await stale.press(), false);
  frame = { value: { text: "Other account draft" }, drafts: [{ field: "/text", match: "new-account" }] };
  assert.equal(await stale.press(), false);
  const closed = draftSave(() => { throw new Error("context-closed"); }, "old", "Old edit", async () => { writes += 1; });
  await assert.rejects(closed.press(), /context-closed/u);
  assert.equal(writes, 0);
});
