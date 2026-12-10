import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { Ajv2020 } from "ajv/dist/2020.js";
import { contributions } from "../fixtures/packaged-artifact/review-declarations.ts";
import { admitQueue, review } from "../fixtures/packaged-artifact/review-author.ts";
import { quotaSettings, reviewSettings, type QuotaSettings, type ReviewSettings } from "../fixtures/packaged-artifact/review-contract.ts";
import { qualifyCandidate, type CandidateEnvelope, type FixturePoint } from "./candidate-envelope-v2.ts";

type Payload = ReviewSettings | QuotaSettings;
const schema: unknown = JSON.parse(readFileSync(new URL(
  "../../docs/qualification/candidate-extension-contribution-v2.schema.json", import.meta.url,
), "utf8"));
assert.ok(typeof schema === "object" && schema !== null && !Array.isArray(schema));
const validate = new Ajv2020({ strict: true, allErrors: true }).compile<CandidateEnvelope>(schema);
const points: readonly FixturePoint<Payload>[] = [
  { id: "document/review", revision: 1, operations: ["add"],
    contracts: [{ id: "document/review-rule", revision: 1, validate: reviewSettings }] },
  { id: "scheduler/admission", revision: 1, operations: ["add"],
    contracts: [{ id: "scheduler/quota", revision: 5, validate: quotaSettings }] },
];
const [document, quota] = contributions;
const check = (values: readonly unknown[], owners = points) => qualifyCandidate(JSON.stringify(values), validate, owners);

function usefulResult(values: readonly unknown[]) {
  const result = check(values);
  assert.ok(result.ok);
  const documentSettings = result.selected.find(value => value.extensionPoint.id === "document/review")?.payload;
  const schedulerSettings = result.selected.find(value => value.extensionPoint.id === "scheduler/admission")?.payload;
  assert.ok(reviewSettings(documentSettings) && quotaSettings(schedulerSettings));
  assert.ok(Object.isFrozen(documentSettings) && Object.isFrozen(schedulerSettings.queues));
  return { finding: review("x".repeat(81), documentSettings), quota: admitQueue("review", 3, schedulerSettings) };
}

test("two different owner payloads retain useful behavior through v2 without input-order priority", () => {
  const expected = { finding: "Title length 81 exceeds 80", quota: { allowed: true, free: 5 } };
  assert.deepEqual(usefulResult(contributions), expected);
  assert.deepEqual(usefulResult([...contributions].reverse()), expected);
  assert.deepEqual(check(contributions, [...points].reverse()), check(contributions));
});

test("crossed owner payloads and identities refuse the complete v2 candidate without a selected prefix", () => {
  const cases = [
    { values: [document, { ...quota, payload: document.payload }], reason: "invalid-contribution-payload" },
    { values: [quota, { ...document, payload: quota.payload }], reason: "invalid-contribution-payload" },
    { values: [{ ...document, extensionPoint: quota.extensionPoint }, quota], reason: "unknown-required-contract" },
    { values: [document, { ...quota, extensionPoint: document.extensionPoint }], reason: "unknown-required-contract" },
    { values: [document, { ...quota, contract: document.contract }], reason: "unknown-required-contract" },
    { values: [document, { ...quota, required: false, payload: document.payload }], reason: "invalid-contribution-payload" },
    { values: [document, { ...quota, payload: { capacity: 8, queues: ["review", "review"] } }], reason: "invalid-contribution-payload" },
  ];
  for (const { values, reason } of cases) assert.deepEqual(check(values), { ok: false, reason });
});

test("point operation admission precedes both semantic owners and optional absence stays explicit", () => {
  let calls = 0;
  const owners = points.map(point => ({ ...point, contracts: point.contracts.map(contract => ({
    ...contract, validate(value: unknown): value is Payload { calls++; return contract.validate(value); },
  })) }));
  assert.deepEqual(check([document, { ...quota, operation: "replace", required: false }], owners),
    { ok: false, reason: "unsupported-point-operation" });
  assert.equal(calls, 0);
  const future = { ...quota, id: "future/panel", required: false,
    extensionPoint: { id: "presentation/panel", revision: 1 }, payload: { title: "Review queue" } };
  const optional = check([document, future, quota]);
  assert.ok(optional.ok);
  assert.deepEqual(optional.selected.map(value => value.id), [document.id, quota.id]);
  assert.deepEqual(optional.omitted, [{ id: "future/panel", reason: "unknown-point" }]);
  assert.deepEqual(check([document, { ...future, required: true }, quota]),
    { ok: false, reason: "unknown-required-point" });
});
