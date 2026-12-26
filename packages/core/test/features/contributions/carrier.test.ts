import { deepEqual, equal, ok, throws } from "node:assert/strict";
import { snapshotMetadata } from "../../../src/index.ts";
import test from "node:test";
import { contributionLimits, matchPointContributions, type OwnerExtensionPoint } from "../../../src/features/contributions/index.ts";

const anything: OwnerExtensionPoint<unknown> = { id: "test/point", revision: 1, contracts: [{ id: "test/value", revision: 1, operation: "add", validate: (_value): _value is unknown => true }] };
const entry = (payload: unknown, id = "test/entry") => ({
  schemaVersion: 2, id, extensionPoint: { id: "test/point", revision: 1 },
  contract: { id: "test/value", revision: 1 }, operation: "add", required: true, payload,
});
const invalid = { ok: false, reason: "invalid-contribution-carrier" };

test("the public inert snapshot detaches plain inputs and refuses accessors before reading", () => {
  const source = { nested: [null, true, 1, "text", {}] };
  const snapshot = snapshotMetadata(source);
  deepEqual(snapshot, source);
  equal(Object.isFrozen(snapshot), true);
  source.nested.push("later");
  deepEqual(snapshot, { nested: [null, true, 1, "text", {}] });
  deepEqual(snapshotMetadata(Object.assign(Object.create(null), { safe: true })), { safe: true });
  let reads = 0;
  const accessor = { get value() { reads += 1; return "hidden"; } };
  for (const value of [accessor, undefined, new Array(1), Object.defineProperty({}, "hidden", { value: true }),
    Object.fromEntries([[Symbol("hidden"), true]]), new Date(), "x".repeat(contributionLimits.textUnits + 1)]) {
    throws(() => snapshotMetadata(value));
  }
  equal(reads, 0);
  deepEqual(snapshotMetadata({}), {});
});

test("metadata getters and toJSON hooks are not executed", () => {
  let calls = 0;
  const getter = Object.defineProperty({}, "text", { enumerable: true, get() { calls += 1; return "executable"; } });
  const toJSON = { toJSON() { calls += 1; return "disguised"; } };
  for (const value of [getter, toJSON, Object.assign([], { extra: true }), new Date(), new Map(), /x/u]) {
    deepEqual(matchPointContributions([entry(value)], [anything]), invalid);
  }
  equal(calls, 0);
});

test("non-JSON values, sparse arrays, symbols and hidden properties are rejected", () => {
  const symbol = Object.fromEntries([[Symbol("hidden"), 1]]);
  const hidden = Object.defineProperty({ text: "visible" }, "secret", { value: 1, enumerable: false });
  const cycle: Record<string, unknown> = {};
  cycle.self = cycle;
  for (const value of [undefined, () => true, 1n, NaN, Infinity, symbol, hidden, cycle, new Array(2)]) {
    deepEqual(matchPointContributions([entry(value)], [anything]), invalid);
  }
  const input = [entry(true)];
  Object.defineProperty(input, "0", { enumerable: true, get() { throw new Error("must not execute"); } });
  deepEqual(matchPointContributions(input, [anything]), invalid);
});

test("the public carrier limits are exact and immutable", () => {
  deepEqual(contributionLimits, {
    contributions: 64, ownerContracts: 64, nodes: 2_048, depth: 16, textUnits: 65_536, identityUnits: 128,
  });
  equal(Object.isFrozen(contributionLimits), true);
});

test("carrier bounds cover entries, depth, total nodes, property names and text", () => {
  const sixtyFour = Array.from({ length: 64 }, (_, index) => entry(null, `test/item-${index}`));
  equal(matchPointContributions(sixtyFour, [anything]).ok, true);
  deepEqual(matchPointContributions([...sixtyFour, entry(null, "test/extra")], [anything]), invalid);
  equal(matchPointContributions([entry("x".repeat(60_000))], [anything]).ok, true);
  deepEqual(matchPointContributions([entry("x".repeat(65_536))], [anything]), invalid);
  deepEqual(matchPointContributions([entry(Object.fromEntries([["x".repeat(65_536), false]]))], [anything]), invalid);
  equal(matchPointContributions([entry(Array.from({ length: 1_000 }, () => false))], [anything]).ok, true);
  deepEqual(matchPointContributions([entry(Array.from({ length: 2_048 }, () => false))], [anything]), invalid);
  let nested: unknown = null;
  for (let index = 0; index < 16; index += 1) nested = [nested];
  deepEqual(matchPointContributions([entry(nested)], [anything]), invalid);
});

test("envelope shape and exact positive safe-integer revisions cannot be bypassed by optional", () => {
  for (const patch of [
    { id: "../escape" }, { id: "x".repeat(129) }, { contract: "unnamespaced" },
    { contract: { id: "test/value", revision: 0 } }, { contract: { id: "test/value", revision: 1.5 } }, { contract: { id: "test/value", revision: Number.MAX_SAFE_INTEGER + 1 } },
    { required: "false" }, { executable: "candidate.js" }, { validate: () => true },
  ]) deepEqual(matchPointContributions([{ ...entry(null), required: false, ...patch }], [anything]), invalid);
  for (const input of [null, {}, [], "[]"]) deepEqual(matchPointContributions(input, [anything]), invalid);
  const highest = { ...anything, revision: Number.MAX_SAFE_INTEGER };
  equal(matchPointContributions([{ ...entry(true), extensionPoint: { id: "test/point", revision: Number.MAX_SAFE_INTEGER } }], [highest]).ok, true);
});

test("data property names and shared subtrees stay inert and detached", () => {
  const shared = { value: "safe" };
  const value = Object.fromEntries([["__proto__", shared], ["constructor", shared], ["prototype", shared]]);
  const result = matchPointContributions([entry(value)], [anything]);
  equal(result.ok, true);
  if (!result.ok) return;
  deepEqual(result.selected.at(0)!.payload, Object.fromEntries(
    ["__proto__", "constructor", "prototype"].map(key => [key, { value: "safe" }]),
  ));
  shared.value = "changed";
  const payload = result.selected.at(0)!.payload;
  ok(typeof payload === "object" && payload !== null);
  equal(Object.getPrototypeOf(payload), Object.getPrototypeOf({}));
  equal(Object.hasOwn(payload, "__proto__"), true);
  const nullPrototype: unknown = Object.assign(Object.create(null), { safe: true });
  equal(matchPointContributions([entry(nullPrototype)], [anything]).ok, true);
});
