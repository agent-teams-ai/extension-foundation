import { deepEqual, throws } from "node:assert/strict";
import test from "node:test";
import { createPointContribution, matchPointContributions, type OwnerExtensionPoint,
  type PointContributionFor } from "../../../src/index.ts";

const text = { operation: "add", id: "review/text", revision: 1,
  validate: (value: unknown): value is { text: string } => typeof value === "object" &&
    value !== null && "text" in value && typeof value.text === "string" } as const;
const count = { operation: "observe", id: "review/count", revision: 2,
  validate: (value: unknown): value is { count: number } => typeof value === "object" &&
    value !== null && "count" in value && typeof value.count === "number" } as const;
const point = { id: "review/rules", revision: 3, contracts: [text, count] } as const satisfies OwnerExtensionPoint<unknown>;

// Compiled with strict NodeNext and Bundler in the Core handoff.
function typeProbes(): void {
  const declaration = createPointContribution(point, text, { id: "title", payload: { text: "Hello" } });
  const exact: PointContributionFor<typeof point> = declaration;
  const operation: "add" = declaration.operation;
  const revision: 3 = declaration.extensionPoint.revision;
  void [exact, operation, revision];
  // @ts-expect-error a foreign payload cannot widen the binding's declared payload.
  createPointContribution(point, text, { id: "wrong", payload: { count: 1 } });
  // @ts-expect-error wrong operation-contract pairing is not a member.
  createPointContribution(point, { ...text, operation: "replace" }, { id: "wrong", payload: { text: "x" } });
  // @ts-expect-error wrong contract revision is not a member.
  createPointContribution(point, { ...text, revision: 2 }, { id: "wrong", payload: { text: "x" } });
  // @ts-expect-error authors cannot supply coordinates.
  createPointContribution(point, text, { id: "wrong", payload: { text: "x" }, schemaVersion: 1 });
}
void typeProbes;

test("author construction preserves exact coordinates and ignores extra input", () => {
  const input = { id: "title", payload: { text: "Hello" }, schemaVersion: 1,
    extensionPoint: { id: "foreign/point", revision: 99 }, contract: { id: "foreign/data", revision: 99 },
    operation: "replace", executable: "untrusted.js" };
  const result = createPointContribution(point, text, input);
  deepEqual(result, { schemaVersion: 2, id: "title", payload: { text: "Hello" }, required: true,
    extensionPoint: { id: "review/rules", revision: 3 }, contract: { id: "review/text", revision: 1 }, operation: "add" });
  deepEqual(createPointContribution(point, count, { id: "counter", payload: { count: 1 }, required: false }).required, false);
  deepEqual(matchPointContributions([result], [point]).ok, true);
  throws(() => Reflect.apply(createPointContribution, undefined,
    [point, { ...text, operation: "replace" }, input]), /contribution.invalid-binding/u);
});

test("obsolete and unknown carriers refuse before owner validators", () => {
  let calls = 0;
  const owner = { ...point, contracts: [{ ...text, validate: (value: unknown): value is { text: string } => {
    calls += 1; return text.validate(value);
  } }] };
  const row = createPointContribution(point, text, { id: "title", payload: { text: "Hello" } });
  const { schemaVersion: _schema, ...untagged } = row;
  for (const input of [untagged, { ...row, schemaVersion: 1 }, { ...row, schemaVersion: 3 },
    { id: "title", contract: "review/text", revision: 1, required: true, payload: { text: "Hello" } }]) {
    deepEqual(matchPointContributions([input], [owner]), { ok: false, reason: "invalid-contribution-carrier" });
  }
  deepEqual(calls, 0);
});
