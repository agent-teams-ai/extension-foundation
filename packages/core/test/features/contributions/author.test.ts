import { deepEqual, equal, ok, throws } from "node:assert/strict";
import test from "node:test";
import { contributionsForBinding, createPointContribution, isContributionOperation, matchPointContributions,
  type ContributionOperation, type MatchedPointContribution, type OwnerExtensionPoint, type PointContribution,
  type PointContributionFor } from "../../../src/features/contributions/index.ts";

const text = { operation: "add", id: "review/text", revision: 1,
  validate: (value: unknown): value is { text: string } => typeof value === "object" &&
    value !== null && "text" in value && typeof value.text === "string" } as const;
const count = { operation: "observe", id: "review/count", revision: 2,
  validate: (value: unknown): value is { count: number } => typeof value === "object" &&
    value !== null && "count" in value && typeof value.count === "number" } as const;
const point = { id: "review/rules", revision: 3, contracts: [text, count] } as const satisfies OwnerExtensionPoint<unknown>;

// Compiled by the Core test typecheck.
function typeProbes(): void {
  const declaration = createPointContribution(point, text, { id: "title", payload: { text: "Hello" } });
  const exact: PointContributionFor<typeof point> = declaration;
  const operation: "add" = declaration.operation;
  const revision: 3 = declaration.extensionPoint.revision;
  void [exact, operation, revision];
  const crossed = { ...declaration, operation: "observe" as const };
  // @ts-expect-error observe cannot use the add contract even when both are valid separately.
  const wrongAuthorPair: PointContributionFor<typeof point> = crossed;
  // @ts-expect-error admitted metadata preserves the same operation-contract pairing.
  const wrongMatchedPair: MatchedPointContribution<typeof point> = crossed;
  const widened: readonly PointContribution[] = [declaration];
  const unproven = contributionsForBinding(widened, point, text);
  // @ts-expect-error projecting plain metadata does not validate the payload.
  const uncheckedPayload: { readonly text: string } = unproven.at(0)!.payload;
  void [wrongAuthorPair, wrongMatchedPair, uncheckedPayload];
  // @ts-expect-error a foreign payload cannot widen the binding's declared payload.
  createPointContribution(point, text, { id: "wrong", payload: { count: 1 } });
  // @ts-expect-error wrong operation-contract pairing is not a member.
  createPointContribution(point, { ...text, operation: "replace" }, { id: "wrong", payload: { text: "x" } });
  // @ts-expect-error wrong contract revision is not a member.
  createPointContribution(point, { ...text, revision: 2 }, { id: "wrong", payload: { text: "x" } });
  // @ts-expect-error created payload is a readonly snapshot.
  declaration.payload.text = "changed";
  // @ts-expect-error group belongs to a feature-owned payload schema, not the generic author envelope.
  createPointContribution(point, text, { id: "wrong", payload: { text: "x" }, group: "extra" });
  // @ts-expect-error authors cannot supply point coordinates.
  createPointContribution(point, text, { id: "wrong", payload: { text: "x" }, extensionPoint: { id: "foreign/point", revision: 1 } });
  // @ts-expect-error authors cannot choose an operation outside their named binding.
  createPointContribution(point, text, { id: "wrong", payload: { text: "x" }, operation: "replace" });
  // @ts-expect-error authors cannot supply coordinates.
  createPointContribution(point, text, { id: "wrong", payload: { text: "x" }, schemaVersion: 1 });
}
void typeProbes;

test("author construction preserves valid schema2 bytes and defaults required", () => {
  const result = createPointContribution(point, text, { id: "title", payload: { text: "Hello" } });
  deepEqual(result, { schemaVersion: 2, id: "title", payload: { text: "Hello" }, required: true,
    extensionPoint: { id: "review/rules", revision: 3 }, contract: { id: "review/text", revision: 1 }, operation: "add" });
  equal(JSON.stringify(result), '{"schemaVersion":2,"id":"title","extensionPoint":{"id":"review/rules","revision":3},"contract":{"id":"review/text","revision":1},"operation":"add","required":true,"payload":{"text":"Hello"}}');
  equal(createPointContribution(point, count, { id: "counter", payload: { count: 1 }, required: false }).required, false);
  equal(matchPointContributions([result], [point]).ok, true);
  throws(() => createPointContribution(point, { ...text, operation: "replace" } as never,
    { id: "title", payload: { text: "Hello" } } as never), /contribution.invalid-binding/u);
});

test("binding projection retains only admitted rows with all five exact coordinates", () => {
  const title = createPointContribution(point, text, { id: "title", payload: { text: "Hello" } });
  const counter = createPointContribution(point, count, { id: "counter", payload: { count: 1 } });
  const result = matchPointContributions([counter, title], [point]);
  ok(result.ok);

  const projected = contributionsForBinding(result.selected, point, text);
  deepEqual(projected, [{
    schemaVersion: 2, id: "title", payload: { text: "Hello" }, required: true,
    extensionPoint: { id: "review/rules", revision: 3 }, contract: { id: "review/text", revision: 1 }, operation: "add",
  }]);
  equal(projected.at(0), result.selected.at(1));
  equal(Object.isFrozen(projected), true);
  deepEqual(contributionsForBinding(result.selected, { ...point, id: "review/other" }, text), []);
  deepEqual(contributionsForBinding(result.selected, { ...point, revision: 4 }, text), []);
  deepEqual(contributionsForBinding(result.selected, point, { ...text, operation: "observe" }), []);
  deepEqual(contributionsForBinding(result.selected, point, { ...text, id: "review/other" }), []);
  deepEqual(contributionsForBinding(result.selected, point, { ...text, revision: 2 }), []);
});

test("unknown and reserved input fields refuse before payload access, including nonliteral input", () => {
  let calls = 0;
  for (const key of ["group", "schemaVersion", "extensionPoint", "operation", "contract", "publisher", "executable"]) {
    const input = { ...Object.fromEntries([[key, "extra"]]), id: "title", get payload() { calls += 1; return { text: "Hello" }; } };
    throws(() => createPointContribution(point, text, input), /contribution.invalid-input/u);
  }
  const variable = { id: "title", payload: { text: "Hello" }, operation: "add" };
  throws(() => createPointContribution(point, text, variable), /contribution.invalid-input/u);
  equal(calls, 0);
});

test("author metadata is detached and recursively frozen, including mutable input arrays", () => {
  const binding = { operation: "add", id: "review/options", revision: 1,
    validate: (_value: unknown): _value is { labels: string[]; nested: { text: string } } => true } as const;
  const owner = { id: "review/rules", revision: 1, contracts: [binding] } as const;
  const source = { labels: ["initial"], nested: { text: "initial" } };
  const row = createPointContribution(owner, binding, { id: "rule", payload: source });
  if (false) {
    // @ts-expect-error returned array metadata is readonly even when source arrays are mutable.
    row.payload.labels.push("typed mutation");
    // @ts-expect-error nested metadata properties are readonly.
    row.payload.nested.text = "typed mutation";
  }
  source.labels.push("late"); source.nested.text = "late";
  deepEqual(row.payload, { labels: ["initial"], nested: { text: "initial" } });
  for (const value of [row, row.extensionPoint, row.contract, row.payload, row.payload.labels, row.payload.nested]) {
    equal(Object.isFrozen(value), true);
  }
  throws(() => Object.assign(row.payload.labels, { 0: "rewrite" }), TypeError);
});

test("invalid author carriers and non-inert or oversized payloads fail without accessors", () => {
  let calls = 0;
  const getter = Object.defineProperty({}, "text", { enumerable: true, get() { calls += 1; return "Hello"; } });
  const toJSON = { toJSON() { calls += 1; return "Hello"; } };
  const hidden = Object.defineProperty({ id: "title", payload: {} }, "extra", { value: true });
  const cycle: { self?: unknown } = {}; cycle.self = cycle;
  let deep: unknown = null;
  for (let index = 0; index < 16; index += 1) deep = [deep];
  for (const input of [null, [], new Date(), {}, { id: "title" }, { id: "title", payload: {}, required: undefined },
    { id: "title", payload: {}, required: null }, { id: "../invalid", payload: {} }, hidden,
    { id: "title", payload: {}, ...Object.fromEntries([[Symbol("extra"), true]]) },
    Object.defineProperty({ id: "title" }, "payload", { enumerable: true, get() { calls += 1; return {}; } }),
    ...[getter, toJSON, cycle, deep, undefined, () => true, "x".repeat(65_536), Array.from({ length: 2_048 }, () => false)]
      .map(payload => ({ id: "title", payload })),
  ]) throws(() => createPointContribution(point, text, input as never), /contribution.invalid-input/u);
  equal(calls, 0);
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

test("the shared operation guard narrows exactly the public Core vocabulary", () => {
  const narrow = (value: unknown): ContributionOperation | undefined => isContributionOperation(value) ? value : undefined;
  for (const value of ["add", "observe", "decorate", "replace"]) equal(narrow(value), value);
  for (const value of [undefined, null, 1, true, "", "ADD", "execute", {}, ["add"]]) equal(narrow(value), undefined);
});
