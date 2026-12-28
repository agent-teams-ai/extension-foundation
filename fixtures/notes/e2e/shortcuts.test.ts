import assert from "node:assert/strict";
import test from "node:test";
import { matchesShortcut } from "../desktop/shortcuts.ts";

test("suggested shortcuts require exact modifiers and never match arbitrary accelerator text", () => {
  const key = { key: "D", ctrlKey: true, metaKey: false, shiftKey: true, altKey: false };
  assert.equal(matchesShortcut("mod+shift+d", key), true);
  assert.equal(matchesShortcut("mod+shift+d", { ...key, ctrlKey: false, metaKey: true }), true);
  assert.equal(matchesShortcut("mod+shift+d", { ...key, altKey: true }), false);
  assert.equal(matchesShortcut("mod+shift+d", { ...key, metaKey: true }), false);
  assert.equal(matchesShortcut("mod+shift+d", { ...key, shiftKey: false }), false);
  for (const value of ["d+anything", "mod+mod+d", "mod+space", "mod+shift+"]) assert.equal(matchesShortcut(value, key), false);
});
