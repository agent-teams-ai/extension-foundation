import assert from "node:assert/strict";
import type { QuotaPlugin, QuotaSettings, ReviewPlugin } from "./review-contract.js";

export const reviewCaseNames = ["empty-title", "ascii-boundary", "ascii-over-limit", "utf16-boundary", "utf16-over-limit",
  "formatter-unused-without-finding", "formatter-once-with-finding", "formatter-exception-identity-no-retry",
  "receiver-allow-once", "receiver-deny-once-no-retry", "receiver-exception-identity-no-retry",
  "quota-allowed", "quota-full", "quota-unknown"] as const;
type ReviewCaseName = typeof reviewCaseNames[number];

export class ReviewContractCaseError extends Error {
  readonly contractCase: ReviewCaseName;
  constructor(contractCase: ReviewCaseName, cause: unknown) {
    super(`Review contract case failed: ${contractCase}`, { cause });
    this.name = "ReviewContractCaseError";
    this.contractCase = contractCase;
  }
}

/** Owner-authored expected results, independent of either implementation source. */
export function checkReviewContract(value: ReviewPlugin & QuotaPlugin) {
  const { review, publishFinding, admitQueue } = value;
  const passed: string[] = [];
  let allowedEffects = 0;
  const check = (name: ReviewCaseName, run: () => void) => {
    try { run(); } catch (cause) { throw new ReviewContractCaseError(name, cause); }
    passed.push(name);
  };
  const settings = Object.freeze({ limit: 5 });
  const quota: QuotaSettings = Object.freeze({ capacity: 8, queues: Object.freeze(["review", "export"]) });

  check("empty-title", () => assert.equal(review("", settings), null));
  check("ascii-boundary", () => assert.equal(review("12345", settings), null));
  check("ascii-over-limit", () =>
    assert.equal(review("123456", settings), "Title length 6 exceeds 5"));
  check("utf16-boundary", () => assert.equal(review("\u{1f600}", { limit: 2 }), null));
  check("utf16-over-limit", () =>
    assert.equal(review("\u{1f600}", { limit: 1 }), "Title length 2 exceeds 1"));
  check("formatter-unused-without-finding", () => {
    const seen: string[] = [];
    const format = (finding: string) => { seen.push(finding); return "unexpected formatting"; };
    assert.equal(review("", settings, format), null);
    assert.equal(review("12345", settings, format), null);
    assert.deepEqual(seen, []);
  });
  check("formatter-once-with-finding", () => {
    const seen: string[] = [];
    const result = review("123456", settings, function(this: void, finding) {
      assert.equal(this, undefined, "The provider must not supply a formatter receiver");
      seen.push(finding);
      return `[formatted] ${finding}`;
    });
    assert.equal(result, "[formatted] Title length 6 exceeds 5");
    assert.deepEqual(seen, ["Title length 6 exceeds 5"]);
  });
  check("formatter-exception-identity-no-retry", () => {
    for (const failure of [new Error("formatter sentinel"), Object.freeze({ code: "formatter sentinel" })]) {
      let calls = 0;
      assert.throws(() => review("123456", settings, () => { calls++; throw failure; }),
        (error: unknown) => error === failure);
      assert.equal(calls, 1);
    }
  });
  check("receiver-allow-once", () => {
    const seen: string[] = [];
    assert.equal(publishFinding("owner finding", function(this: void, finding) {
      assert.equal(this, undefined, "The provider must not supply a callback receiver");
      seen.push(finding); allowedEffects++; return true;
    }), true);
    assert.deepEqual(seen, ["owner finding"]);
  });
  check("receiver-deny-once-no-retry", () => {
    const seen: string[] = [];
    assert.equal(publishFinding("denied finding", finding => { seen.push(finding); return false; }), false);
    assert.deepEqual(seen, ["denied finding"]);
  });
  check("receiver-exception-identity-no-retry", () => {
    for (const failure of [new Error("receiver sentinel"), "receiver sentinel"]) {
      const seen: string[] = [];
      assert.throws(() => publishFinding("failed finding", finding => { seen.push(finding); throw failure; }),
        (error: unknown) => error === failure);
      assert.deepEqual(seen, ["failed finding"]);
    }
  });
  check("quota-allowed", () =>
    assert.deepEqual(admitQueue("review", 3, quota), { allowed: true, free: 5 }));
  check("quota-full", () =>
    assert.deepEqual(admitQueue("review", 8, quota), { allowed: false, free: 0 }));
  check("quota-unknown", () =>
    assert.deepEqual(admitQueue("unknown", 3, quota), { allowed: false, free: 5 }));
  assert.deepEqual(passed, reviewCaseNames);
  return Object.freeze({ cases: Object.freeze(passed), allowedEffects });
}
