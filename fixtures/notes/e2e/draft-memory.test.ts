import assert from "node:assert/strict";
import test from "node:test";
import { draftMemory } from "@hana/desk/draft-memory";

test("ordinary edits remain suspended until a fresh exact Host field match, without replay", () => {
  const memory = draftMemory();
  memory.remember("p1", "opaque-account-install-object-field-schema-view", "Unsent edit");
  assert.equal(memory.restore("p1", undefined), undefined);
  assert.equal(memory.restore("p1", [{ field: "/text", match: "opaque-account-install-object-field-schema-view" }]), "Unsent edit");
  assert.equal(memory.restore("p1", [{ field: "/text", match: "another-account-or-installation" }]), undefined);
  assert.equal(memory.restore("p1", [{ field: "/text", match: "opaque-account-install-object-field-schema-view" }]), undefined);
  memory.remember("p1", "current", "Another edit");
  assert.equal(memory.restore("p1", [{ field: "/secret", match: "current" }]), undefined);
  memory.remember("p1", "current", "Another edit");
  assert.equal(memory.restore("p1", []), undefined);
  assert.equal(memory.restore("p1", [{ field: "/text", match: "current" }]), undefined);
});

test("restoration bounds retain existing edits and reject unidentified or oversized input", () => {
  const memory = draftMemory();
  for (let index = 0; index < 32; index += 1) memory.remember(String(index), "match", "edit" + index);
  memory.remember("overflow", "match", "unretained");
  assert.equal(memory.restore("overflow", [{ field: "/text", match: "match" }]), undefined);
  assert.equal(memory.restore("0", [{ field: "/text", match: "match" }]), "edit0");
  memory.remember("0", undefined, "unidentified");
  assert.equal(memory.restore("0", [{ field: "/text", match: "match" }]), undefined);
  memory.remember("0", "match", "x".repeat(65537));
  assert.equal(memory.restore("0", [{ field: "/text", match: "match" }]), undefined);
});

test("independent authored contribution slots do not discard a neighboring edit", () => {
  const memory = draftMemory();
  memory.remember("panel-1:p1", "viewer-contribution-1", "First edit");
  memory.remember("panel-2:p1", "viewer-contribution-2", "Second edit");
  assert.equal(memory.restore("panel-2:p1", [{ field: "/text", match: "viewer-contribution-2" }]), "Second edit");
  assert.equal(memory.restore("panel-1:p1", [{ field: "/text", match: "another-account" }]), undefined);
  assert.equal(memory.restore("panel-2:p1", [{ field: "/text", match: "viewer-contribution-2" }]), "Second edit");
});
