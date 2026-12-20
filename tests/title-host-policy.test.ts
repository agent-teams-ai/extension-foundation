import assert from "node:assert/strict";
import test from "node:test";
import { createTitleHost, type TitleSelection, type TitleConsent } from "./fixtures/packaged-artifact/title-host-policy.ts";
import { chainPoints, titleRuleBinding, titleRulePoint, headingBinding, headingPoint, headingMetadata } from "./fixtures/packaged-artifact/title-rule-contract.ts";

function fixture() {
  let selection: TitleSelection = { planId: "TEST/plan", user: "TEST/user", workspace: "TEST/workspace", installation: "TEST/install",
    artifacts: ["TEST/artifact"], policyRevision: "TEST/policy", configurationRevision: "TEST/config", permission: "personal-title/button/self",
    candidate: { generationId: "TEST/B", closureId: "TEST/plan", contract: { id: "TEST/title", revision: "1" }, profile: "cooperative-operation-v1" } };
  let consent: TitleConsent | undefined = selection;
  let reads = 0, calls = 0;
  const unavailable = new Set<string>();
  let operation: (signal: AbortSignal) => Promise<readonly string[]> = async () => [];
  const host = createTitleHost({ current: () => ({ user: selection.user, workspace: selection.workspace, document: "TEST/document", revision: "1" }),
    selection: () => selection, consent: () => consent, authorityRevision: () => "1",
    isActiveCandidate: candidate => candidate.generationId === selection.candidate.generationId,
    canRead: () => true, canServe: candidate => !unavailable.has(candidate.generationId),
    confirm: preview => { consent = preview; return true; }, readTitle: () => { reads++; return "TEST title"; },
    invoke: async (_title, signal) => { calls++; return operation(signal); }, receive: () => true });
  return { host, unavailable, setOperation: (next: typeof operation) => { operation = next; }, counters: () => ({ reads, calls }),
    replace: () => { selection = { ...selection, candidate: { ...selection.candidate, generationId: "TEST/C" } }; consent = undefined; } };
}

test("actual Host refuses a failed serving generation before read and admits separately confirmed C", async () => {
  const f = fixture();
  try {
    f.setOperation(async () => { f.unavailable.add("TEST/B"); throw new Error("TEST/serving-failure"); });
    assert.deepEqual(await f.host.run(f.host.button()), { status: "error", code: "execution-failed" });
    const before = f.counters();
    assert.deepEqual(await f.host.run(f.host.button()), { status: "refused", code: "serving-unavailable" });
    assert.deepEqual(f.counters(), before);
    f.replace(); f.setOperation(async () => []);
    assert.deepEqual(await f.host.run(f.host.button()), { status: "refused", code: "no-consent" });
    assert.equal(f.host.confirm(f.host.preview()), true);
    assert.deepEqual(await f.host.run(f.host.button()), { status: "fits" });
  } finally { f.host.close(); }
});

test("resource errors and cancellation do not imply a permanent serving fault", async () => {
  const f = fixture();
  try {
    f.setOperation(async () => { throw new Error("TEST/resource-unavailable"); });
    assert.deepEqual(await f.host.run(f.host.button()), { status: "error", code: "execution-failed" });
    f.setOperation(async () => []);
    assert.deepEqual(await f.host.run(f.host.button()), { status: "fits" });
    const ready = Promise.withResolvers<readonly string[]>();
    f.setOperation(async () => ready.promise);
    const pending = f.host.run(f.host.button()); f.host.cancel(); ready.resolve([]);
    assert.deepEqual(await pending, { status: "error", code: "cancelled" });
    f.setOperation(async () => []);
    assert.deepEqual(await f.host.run(f.host.button()), { status: "fits" });
    assert.equal(f.unavailable.size, 0);
  } finally { f.host.close(); }
});

test("Host finding grammar accepts panel semicolons and the complete bounded aggregate", async () => {
  const f = fixture();
  try {
    f.setOperation(async () => ["One; two", "Three"]);
    assert.deepEqual(await f.host.run(f.host.button()), { status: "remark", text: "One; two; Three" });
    const findings = Array.from({ length: 8 }, () => "A".repeat(160));
    f.setOperation(async () => findings);
    assert.deepEqual(await f.host.run(f.host.button()), { status: "remark", text: findings.join("; ") });
    assert.equal(findings.join("; ").length, 1294);
    f.setOperation(async () => ["<img>"]);
    assert.deepEqual(await f.host.run(f.host.button()), { status: "error", code: "invalid-output" });
  } finally { f.host.close(); }
});

test("published Title descriptors and nested contract and operation arrays are runtime immutable", () => {
  for (const value of [chainPoints, chainPoints.review, chainPoints.title, chainPoints.review.operations, chainPoints.title.operations,
    titleRuleBinding, titleRulePoint, titleRulePoint.contracts, headingBinding, headingPoint, headingPoint.contracts]) assert.equal(Object.isFrozen(value), true);
  assert.equal(Reflect.set(titleRuleBinding, "operation", "replace"), false);
  assert.equal(Reflect.set(headingBinding, "revision", 99), false);
  assert.equal(Reflect.set(titleRulePoint.contracts, 0, headingBinding), false);
  assert.equal(Reflect.set(chainPoints.title.operations, 0, "replace"), false);
  assert.equal(titleRulePoint.contracts[0], titleRuleBinding);
  assert.deepEqual(chainPoints.title.operations, ["add"]);
});


test("heading metadata requires an own kind on a non-array object", () => {
  assert.equal(headingMetadata({ kind: "heading-check" }), true);
  const inherited: unknown = Object.assign(Object.create({ kind: "heading-check" }), { unrelated: true });
  assert.equal(headingMetadata(inherited), false);
  assert.equal(headingMetadata(Object.create({ kind: "heading-check" })), false);
  const array: unknown[] = [];
  Object.defineProperty(array, "kind", { value: "heading-check", enumerable: true });
  assert.equal(headingMetadata(array), false);
  assert.equal(headingMetadata({ kind: "heading-check", extra: true }), false);
  const hiddenKind = Object.defineProperty({ unrelated: true }, "kind", { value: "heading-check" });
  assert.equal(headingMetadata(hiddenKind), false);
});
