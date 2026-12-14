import assert from "node:assert/strict";
import test from "node:test";
import { contributions } from "../fixtures/packaged-artifact/review-declarations.ts";
import { admitQueue, publishFinding, review } from "../fixtures/packaged-artifact/review-author.ts";
import { quotaSettings, reviewSettings, type QuotaPlugin, type QuotaSettings, type ReviewPlugin, type ReviewSettings } from "../fixtures/packaged-artifact/review-contract.ts";
import { checkReviewContract, ReviewContractCaseError } from "../fixtures/packaged-artifact/review-conformance.ts";
import { qualifyCandidate, type CandidateEnvelope, type FixturePoint } from "./candidate-envelope-v2.ts";

type Payload = ReviewSettings | QuotaSettings;
const points: readonly FixturePoint<Payload>[] = [
  { id: "document/review", revision: 1,
    contracts: [{ operation: "add", id: "document/review-rule", revision: 1, validate: reviewSettings }] },
  { id: "scheduler/admission", revision: 1,
    contracts: [{ operation: "add", id: "scheduler/quota", revision: 5, validate: quotaSettings }] },
];
const [document, quota] = contributions;
const check = (values: readonly unknown[], owners = points) => qualifyCandidate(JSON.stringify(values), owners);
const refused = (reason: string, { id, extensionPoint, contract, operation }: CandidateEnvelope) =>
  ({ ok: false, reason, contribution: { id, extensionPoint, contract, operation } });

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
    { values: [{ ...document, extensionPoint: quota.extensionPoint }, quota], reason: "unknown-required-contract", first: true },
    { values: [document, { ...quota, extensionPoint: document.extensionPoint }], reason: "unknown-required-contract" },
    { values: [document, { ...quota, contract: document.contract }], reason: "unknown-required-contract" },
    { values: [document, { ...quota, required: false, payload: document.payload }], reason: "invalid-contribution-payload" },
    { values: [document, { ...quota, payload: { capacity: 8, queues: ["review", "review"] } }], reason: "invalid-contribution-payload" },
  ];
  for (const { values, reason, first } of cases) {
    assert.deepEqual(check(values), refused(reason, values.at(first ? 0 : -1)!));
  }
});

test("point operation admission precedes both semantic owners and optional absence stays explicit", () => {
  let calls = 0;
  const owners = points.map(point => ({ ...point, contracts: point.contracts.map(contract => ({
    ...contract, validate(value: unknown): value is Payload { calls++; return contract.validate(value); },
  })) }));
  const wrongOperation = { ...quota, operation: "replace" as const, required: false };
  assert.deepEqual(check([document, wrongOperation], owners), refused("unsupported-point-operation", wrongOperation));
  assert.equal(calls, 0);
  const future = { ...quota, id: "future/panel", required: false,
    extensionPoint: { id: "presentation/panel", revision: 1 }, payload: { title: "Review queue" } };
  const optional = check([document, future, quota]);
  assert.ok(optional.ok);
  assert.deepEqual(optional.selected.map(value => value.id), [document.id, quota.id]);
  assert.deepEqual(optional.omitted, [{ id: "future/panel", reason: "unknown-point" }]);
  assert.deepEqual(check([document, { ...future, required: true }, quota]), refused("unknown-required-point", future));
});

test("ordinary receiver-free calls retain bound-class and closure author ergonomics", () => {
  class Author {
    readonly prefix = "";
    review(this: Author, title: string, settings: ReviewSettings, format?: Parameters<ReviewPlugin["review"]>[2]) {
      return review(this.prefix + title, settings, format);
    }
  }
  const author = new Author();
  for (const implementation of [author.review.bind(author),
    (title: string, settings: ReviewSettings, format?: Parameters<ReviewPlugin["review"]>[2]) => author.review(title, settings, format)]) {
    assert.equal(checkReviewContract({ review: implementation, publishFinding, admitQueue }).cases.length, 14);
  }
  const callbacks = {
    prefix: "[bound] ", accepted: true,
    format(this: { prefix: string }, finding: string) { return this.prefix + finding; },
    receive(this: { accepted: boolean }, _finding: string) { return this.accepted; },
  };
  assert.equal(review("123456", { limit: 5 }, callbacks.format.bind(callbacks)), "[bound] Title length 6 exceeds 5");
  assert.equal(publishFinding("finding", callbacks.receive.bind(callbacks)), true);
});

test("the semantic oracle rejects receiver-dependent methods accepted by structural assignment", () => {
  // Inferred object-method receivers are not represented by a TypeScript this parameter.
  const dependentReview = { prefix: "", publishFinding, admitQueue,
    review(title: string, settings: ReviewSettings, format?: Parameters<ReviewPlugin["review"]>[2]) {
      return review(this.prefix + title, settings, format);
    } };
  const dependentPublish = { accepted: true, review, admitQueue,
    publishFinding(finding: string, receive: Parameters<ReviewPlugin["publishFinding"]>[1]) {
      return this.accepted && publishFinding(finding, receive);
    } };
  const dependentQuota = { enabled: true, review, publishFinding,
    admitQueue(queue: string, occupied: number, settings: QuotaSettings) {
      return { ...admitQueue(queue, occupied, settings), allowed: this.enabled && admitQueue(queue, occupied, settings).allowed };
    } };
  for (const [value, contractCase] of [[dependentReview, "empty-title"], [dependentPublish, "receiver-allow-once"],
    [dependentQuota, "quota-allowed"]] as const) {
    assert.throws(() => checkReviewContract(value), error => error instanceof ReviewContractCaseError && error.contractCase === contractCase);
  }
});

test("the semantic oracle observes a supplied formatter or finding receiver context", () => {
  const wrongFormatter: ReviewPlugin & QuotaPlugin = { publishFinding, admitQueue,
    review: (title, settings, format) => review(title, settings, format === undefined ? undefined
      : finding => Reflect.apply(format, { unpromised: true }, [finding]) as string),
  };
  const wrongReceiver: ReviewPlugin & QuotaPlugin = { review, admitQueue,
    publishFinding: (finding, receive) => Reflect.apply(receive, { unpromised: true }, [finding]) as boolean,
  };
  for (const [value, contractCase] of [[wrongFormatter, "formatter-once-with-finding"], [wrongReceiver, "receiver-allow-once"]] as const) {
    assert.throws(() => checkReviewContract(value), error => error instanceof ReviewContractCaseError && error.contractCase === contractCase);
  }
});
