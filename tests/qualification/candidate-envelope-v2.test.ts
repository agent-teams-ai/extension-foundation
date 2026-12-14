import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { Ajv2020 } from "ajv/dist/2020.js";
import { matchPointContributions, type OwnerContract, type OwnerExtensionPoint } from "@extension-foundation/core";
import {
  fixtureEncodedByteLimit,
  qualifyCandidate,
  type CandidateEnvelope,
  type CandidateOperation,
  type FixturePoint,
} from "./candidate-envelope-v2.ts";

const readJson = (name: string): unknown => JSON.parse(readFileSync(
  new URL(`../../docs/qualification/${name}`, import.meta.url), "utf8",
));
const ajv = new Ajv2020({ strict: true, allErrors: true });
const schema = readJson("candidate-extension-contribution-v2.schema.json");
assert.ok(typeof schema === "object" && schema !== null && !Array.isArray(schema));
const validate = ajv.compile<CandidateEnvelope>(schema);
const operations: readonly CandidateOperation[] = ["add", "observe", "decorate", "replace"];
interface Value { readonly value: number }
const contract: OwnerContract<Value> = {
  id: "fixture/value", revision: 1,
  validate(value): value is Value {
    return typeof value === "object" && value !== null && Object.keys(value).join() === "value" &&
      "value" in value && typeof value.value === "number" && Number.isFinite(value.value);
  },
};
const points: readonly FixturePoint<Value>[] = [{
  id: "fixture/point", revision: 1, contracts: operations.map(operation => ({ ...contract, operation })),
}];
function entry(operation: CandidateOperation = "add", patch: Partial<CandidateEnvelope> = {}): CandidateEnvelope {
  return { schemaVersion: 2, id: `fixture/${operation}`, extensionPoint: { id: "fixture/point", revision: 1 },
    contract: { id: contract.id, revision: contract.revision }, operation, required: true, payload: { value: 7 }, ...patch };
}
const check = (entries: readonly unknown[], owners = points) => qualifyCandidate(JSON.stringify(entries), owners);
function refuses(entries: readonly unknown[], reason: string, owners = points): void {
  const result = check(entries, owners);
  if (reason === "invalid-contribution-carrier" || reason === "duplicate-contribution-identity") {
    assert.deepEqual(result, { ok: false, reason });
    return;
  }
  // These vectors deliberately put the first incompatible entry last.
  const culprit = entries.at(-1);
  assert.ok(validate(culprit));
  const { id, extensionPoint, contract, operation } = culprit;
  assert.deepEqual(result, { ok: false, reason, contribution: { id, extensionPoint, contract, operation } });
}

test("the committed draft 2020-12 schema executes every structural vector", () => {
  const vectors = readJson("candidate-extension-contribution-v2.vectors.json") as {
    cases: { id: string; expect: string; failure?: string; value: unknown }[];
  };
  assert.equal(vectors.cases.length, 12);
  for (const vector of vectors.cases) {
    assert.equal(validate(vector.value), vector.expect === "accept", vector.id);
    if (vector.failure) assert.ok(validate.errors?.some(error => error.keyword === vector.failure), vector.id);
  }
});

test("the neutral point matcher preserves every decision in the earlier independent structural corpus", () => {
  const vectors = readJson("candidate-extension-contribution-v2.vectors.json") as {
    cases: { id: string; expect: string; value: unknown }[];
  };
  assert.equal(vectors.cases.length, 12);
  const acceptAnything = (_value: unknown): _value is unknown => true;
  const owners: readonly OwnerExtensionPoint<unknown>[] = [
    { id: "agent-teams/review/actions", revision: 1, contracts: [{ operation: "add", id: "acme/review/action-contribution", revision: 1, validate: acceptAnything }] },
    { id: "agent-teams/review/lifecycle", revision: 1, contracts: [{ operation: "observe", id: "acme/review/observer-contribution", revision: 1, validate: acceptAnything }] },
    { id: "agent-teams/review/submit-operation", revision: 1, contracts: [{ operation: "decorate", id: "acme/review/submit-decorator", revision: 1, validate: acceptAnything }] },
    { id: "agent-teams/review/scoring-provider", revision: 1, contracts: [{ operation: "replace", id: "acme/review/scorer-provider", revision: 1, validate: acceptAnything }] },
  ];
  for (const vector of vectors.cases) {
    assert.equal(matchPointContributions([vector.value], owners).ok, vector.expect === "accept", vector.id);
  }
});

test("all four candidate operation descriptors traverse JSON and the public point matcher", () => {
  const source = operations.map(operation => entry(operation));
  const result = check(source);
  assert.deepEqual(result, { ok: true, selected: source, omitted: [] });
  assert.ok(result.ok);
  assert.ok(Object.isFrozen(result) && Object.isFrozen(result.selected));
  for (const selected of result.selected) {
    assert.ok(Object.isFrozen(selected) && Object.isFrozen(selected.payload));
    assert.ok(Object.isFrozen(selected.extensionPoint) && Object.isFrozen(selected.contract));
  }
  // This proves descriptor admission, not Observe delivery or Decorate/Replace execution.
});

test("malformed and optional malformed carriers reject before owner payload validation", () => {
  assert.deepEqual(qualifyCandidate("{", points), { ok: false, reason: "invalid-json" });
  for (const input of ["null", "{}", "[]"]) {
    assert.deepEqual(qualifyCandidate(input, points), { ok: false, reason: "invalid-contribution-carrier" });
  }
  refuses([null], "invalid-contribution-carrier");
  refuses([{ ...entry(), operation: "remove", required: false }], "invalid-contribution-carrier");
  refuses([{ ...entry(), required: false, factory: "./plugin.js" }], "invalid-contribution-carrier");
  refuses([{ ...entry(), required: false, extensionPoint: { id: "fixture/missing", revision: 1 },
    factory: "./plugin.js" }], "invalid-contribution-carrier");
  refuses([{ ...entry(), extensionPoint: { id: "fixture/point", revision: 0 } }], "invalid-contribution-carrier");
  refuses(Array.from({ length: 65 }, (_, index) => entry("add", { id: `fixture/item-${index}` })),
    "invalid-contribution-carrier");
});

test("extension-point identity and exact revision gate the entire candidate", () => {
  const absent = { id: "fixture/missing", revision: 1 };
  const next = { id: "fixture/point", revision: 2 };
  refuses([entry(), entry("observe", { extensionPoint: absent })], "unknown-required-point");
  refuses([entry("add", { extensionPoint: next })], "unsupported-required-point-revision");
  const result = check([entry("add", { extensionPoint: absent, required: false }),
    entry("observe", { extensionPoint: next, required: false }), entry("replace")]);
  assert.ok(result.ok);
  assert.deepEqual(result.selected.map(value => value.id), ["fixture/replace"]);
  assert.deepEqual(result.omitted, [
    { id: "fixture/add", reason: "unknown-point" },
    { id: "fixture/observe", reason: "unsupported-point-revision" },
  ]);
});

test("unsupported operation refuses even when optional and before every owner payload predicate", () => {
  let calls = 0;
  const owners: readonly FixturePoint<Value>[] = [{ ...points[0]!,
    contracts: [{ ...contract, operation: "add", validate(value): value is Value { calls += 1; return contract.validate(value); } }] }];
  refuses([entry(), entry("replace", { required: false })], "unsupported-point-operation", owners);
  assert.equal(calls, 0);
});

test("known point operations never admit another operation's payload contract, even when optional", () => {
  let calls = 0;
  const counted = (value: unknown): value is Value => { calls++; return contract.validate(value); };
  const owners: readonly FixturePoint<Value>[] = [{ id: "fixture/point", revision: 1, contracts: [
    { ...contract, operation: "add", validate: counted },
    { id: "fixture/observation", revision: 1, operation: "observe", validate: counted },
  ] }];
  const observation = entry("observe", { contract: { id: "fixture/observation", revision: 1 } });
  assert.equal(check([entry(), observation], owners).ok, true);
  assert.equal(calls, 2, "Both exact tuples reach the real owner predicates");
  for (const required of [true, false]) {
    calls = 0;
    refuses([entry(), { ...observation, contract: entry().contract, required }], "unsupported-operation-contract", owners);
    assert.equal(calls, 0, "A mismatched later tuple must refuse before the valid prefix's predicate");
  }
});

test("existing required and optional payload-contract rules remain exact and point-scoped", () => {
  const unknown = { id: "fixture/unknown", revision: 1 };
  const next = { id: contract.id, revision: 2 };
  refuses([entry("add", { contract: unknown })], "unknown-required-contract");
  refuses([entry("add", { contract: next })], "unsupported-required-revision");
  refuses([entry("add", { required: false, payload: { value: "invalid" } })], "invalid-contribution-payload");
  const result = check([entry("add", { contract: unknown, required: false }),
    entry("observe", { contract: next, required: false })]);
  assert.deepEqual(result, { ok: true, selected: [], omitted: [
    { id: "fixture/add", reason: "unknown-contract" },
    { id: "fixture/observe", reason: "unsupported-revision" },
  ] });
  const other = { ...points[0]!, id: "fixture/other", contracts: operations.map(operation =>
    ({ ...contract, id: "fixture/other-value", operation })) };
  refuses([entry("add", { contract: { id: "fixture/other-value", revision: 1 } })],
    "unknown-required-contract", [...points, other]);
});

test("duplicate identity rejects across different points and optional omissions", () => {
  refuses([entry(), entry("observe", { id: "fixture/add", required: false,
    extensionPoint: { id: "fixture/missing", revision: 1 } })], "duplicate-contribution-identity");
});

test("byte, finite-number, node and depth limits apply before every owner payload callback", () => {
  let calls = 0;
  const owners: readonly FixturePoint<Value>[] = [{ ...points[0]!, contracts: [{ ...contract, operation: "add",
    validate(value): value is Value { calls++; return contract.validate(value); } }] }];
  const oversized = JSON.stringify([entry("add", { payload: { value: "\u00e9".repeat(fixtureEncodedByteLimit / 2) } })]);
  assert.ok(oversized.length < fixtureEncodedByteLimit);
  assert.deepEqual(qualifyCandidate(oversized, owners), { ok: false, reason: "encoded-byte-limit" });
  const nonfinite = JSON.stringify([entry()]).replace('"value":7', '"value":1e400');
  assert.deepEqual(qualifyCandidate(nonfinite, owners), { ok: false, reason: "invalid-contribution-carrier" });
  const manyNodes = JSON.stringify([entry("add", { payload: Array.from({ length: 2_048 }, () => 0) })]);
  assert.deepEqual(qualifyCandidate(manyNodes, owners), { ok: false, reason: "invalid-contribution-carrier" });
  let deep: unknown = 1;
  for (let index = 0; index < 20; index += 1) deep = { nested: deep };
  assert.deepEqual(qualifyCandidate(JSON.stringify([entry("add", { payload: deep })]), owners),
    { ok: false, reason: "invalid-contribution-carrier" });
  assert.equal(calls, 0);
});

test("owner predicates see frozen data and cannot change later owner definitions", () => {
  const later = { ...contract, operation: "observe" as const, validate: (_value: unknown): _value is Value => false };
  const second = { ...points[0]!, id: "fixture/second", contracts: [later] };
  const first = { ...points[0]!, contracts: [{ ...contract, operation: "add" as const, validate(value: unknown): value is Value {
    assert.ok(Object.isFrozen(value));
    assert.throws(() => Object.assign(value as object, { value: 99 }), TypeError);
    later.validate = contract.validate;
    return contract.validate(value);
  } }] };
  refuses([entry(), entry("observe", { extensionPoint: { id: second.id, revision: 1 } })],
    "invalid-contribution-payload", [first, second]);
});

test("declaration order is stable and point registry order never selects precedence", () => {
  const other = { ...points[0]!, id: "fixture/other" };
  const entries = [entry(), entry("observe", { extensionPoint: { id: other.id, revision: 1 } })];
  assert.deepEqual(check(entries, [...points, other]), check(entries, [other, ...points]));
  const reversed = check([...entries].reverse(), points.concat(other));
  assert.ok(reversed.ok);
  assert.deepEqual(reversed.selected.map(value => value.id), ["fixture/observe", "fixture/add"]);
  const omitted = check([entry("add", { contract: { id: "fixture/missing", revision: 1 }, required: false }),
    entry("observe", { extensionPoint: { id: "fixture/absent", revision: 1 }, required: false })]);
  assert.ok(omitted.ok);
  assert.deepEqual(omitted.omitted.map(value => value.id), ["fixture/add", "fixture/observe"]);
});

test("the TEST Host exposes no selected prefix after any refusal", () => {
  const exposed: string[] = [];
  const host = (entries: readonly unknown[]) => {
    const decision = check(entries);
    if (decision.ok) for (const value of decision.selected) exposed.push(value.id);
    return decision;
  };
  assert.equal(host([entry(), entry("observe", { payload: { value: false } })]).ok, false);
  assert.deepEqual(exposed, []);
  assert.equal(host([entry(), { ...entry("replace"), operation: "remove" }]).ok, false);
  assert.deepEqual(exposed, []);
  assert.equal(host([entry(), entry("decorate")]).ok, true);
  assert.deepEqual(exposed, ["fixture/add", "fixture/decorate"]);
});
