import assert from "node:assert/strict";
import test from "node:test";
import { connectionAccount } from "../src/profile.ts";

test("only the private application selects a fixed supported connection account", () => {
  assert.deepEqual(connectionAccount(undefined), { kind: "person", id: "local" });
  assert.deepEqual(connectionAccount("other"), { kind: "person", id: "other" });
  assert.equal(Object.isFrozen(connectionAccount("local")), true);
  assert.throws(() => connectionAccount('{"kind":"person","id":"local"}'), /notes-profile-invalid/u);
});
