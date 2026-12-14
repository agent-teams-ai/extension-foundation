import { deepEqual, equal, ok } from "node:assert/strict";
import test from "node:test";
import { matchPointContributions } from "../../../src/features/contributions/index.ts";
import type { ContributionOperation, OwnerExtensionPoint, PointContribution } from "../../../src/features/contributions/index.ts";

interface TitleV1 { readonly text: string }
interface TitleV2 { readonly text: string; readonly uppercase: boolean }
type Title = TitleV1 | TitleV2;
const record = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const entry = (id: string, pointRevision = 1, contractRevision = 1,
  payload: Title = { text: "Hello" }, operation: ContributionOperation = "add"): PointContribution<Title> => ({
  schemaVersion: 2, id, extensionPoint: { id: "document/review", revision: pointRevision },
  contract: { id: "document/title", revision: contractRevision }, operation, required: true, payload,
});


const refused = (reason: string, { id, extensionPoint, contract, operation }: PointContribution) =>
  ({ ok: false, reason, contribution: { id, extensionPoint, contract, operation } });

function owners(calls: string[]): readonly OwnerExtensionPoint<Title>[] {
  const legacy = { operation: "add" as const, id: "document/title", revision: 1,
    validate: (value: unknown): value is TitleV1 => {
      calls.push("legacy");
      return record(value) && Object.keys(value).join(",") === "text" && typeof value.text === "string";
    },
  };
  const next = { operation: "add" as const, id: "document/title", revision: 2,
    validate: (value: unknown): value is TitleV2 => {
      calls.push("next");
      return record(value) && Object.keys(value).sort().join(",") === "text,uppercase" &&
        typeof value.text === "string" && typeof value.uppercase === "boolean";
    },
  };
  return [
    { id: "document/review", revision: 1, contracts: [next, legacy] },
    { id: "document/review", revision: 2, contracts: [{ ...next, operation: "replace" }] },
  ];
}

test("explicit point and payload revisions coexist and select only their exact validators", () => {
  const calls: string[] = [];
  const points = owners(calls);
  const input = [entry("new", 1, 2, { text: "Hello", uppercase: true }), entry("old"),
    entry("replacement", 2, 2, { text: "World", uppercase: false }, "replace")];
  const result = matchPointContributions(input, points);
  ok(result.ok);
  deepEqual(result.selected, input);
  deepEqual(result.omitted, []);
  deepEqual(calls, ["next", "legacy", "next"]);
  deepEqual(result.selected.map(({ payload }) =>
    "uppercase" in payload && payload.uppercase ? payload.text.toUpperCase() : payload.text), ["HELLO", "Hello", "World"]);
  calls.length = 0;
  const reordered = points.map(point => ({ ...point, contracts: [...point.contracts].reverse() })).reverse();
  deepEqual(matchPointContributions(input, reordered), result);
  deepEqual(calls, ["next", "legacy", "next"]);
});

test("duplicate complete point or operation-contract identities refuse before any payload validator", () => {
  const calls: string[] = [];
  const points = owners(calls);
  const first = points.at(0)!;
  const next = first.contracts.at(0)!;
  for (const invalid of [
    [...points, { ...first, contracts: [next] }],
    [{ ...first, contracts: [...first.contracts, { ...next, validate: (_value: unknown): _value is Title => true }] }],
  ]) deepEqual(matchPointContributions([entry("old")], invalid), { ok: false, reason: "invalid-owner-points" });
  equal(calls.length, 0);
});

test("a later unlisted or unknown required revision refuses the whole mixed batch before callbacks", () => {
  const calls: string[] = [];
  const points = owners(calls);
  const prefix = [entry("old"), entry("new", 1, 2, { text: "Hello", uppercase: true })];
  for (const [later, reason] of [
    [entry("future-point", 3), "unsupported-required-point-revision"],
    [entry("future-payload", 1, 3), "unsupported-required-revision"],
    [{ ...entry("unknown-point"), extensionPoint: { id: "missing/point", revision: 1 } }, "unknown-required-point"],
    [{ ...entry("unknown-payload"), contract: { id: "missing/payload", revision: 1 } }, "unknown-required-contract"],
  ] as const) {
    deepEqual(matchPointContributions([...prefix, later], points), refused(reason, later));
    equal(calls.length, 0);
  }
});

test("optional future revisions remain ordered omissions beside supported old and new declarations", () => {
  const calls: string[] = [];
  const futurePoint = { ...entry("future-point", 3), required: false };
  const futurePayload = { ...entry("future-payload", 1, 3), required: false };
  const result = matchPointContributions([futurePoint, entry("old"), futurePayload,
    entry("new", 1, 2, { text: "Hello", uppercase: true })], owners(calls));
  ok(result.ok);
  deepEqual(result.selected.map(value => value.id), ["old", "new"]);
  deepEqual(result.omitted, [
    { id: "future-point", extensionPoint: futurePoint.extensionPoint, contract: futurePoint.contract,
      operation: "add", reason: "unsupported-point-revision" },
    { id: "future-payload", extensionPoint: futurePayload.extensionPoint, contract: futurePayload.contract,
      operation: "add", reason: "unsupported-revision" },
  ]);
  deepEqual(calls, ["legacy", "next"]);
});

test("explicit support does not convert payloads or hide an invalid optional known revision", () => {
  for (const [revision, payload] of [
    [2, { text: "old shape" }], [1, { text: "new shape", uppercase: true }],
  ] as const) {
    const calls: string[] = [];
    const result = matchPointContributions([entry("prefix"),
      { ...entry("incompatible", 1, revision, payload), required: false }], owners(calls));
    deepEqual(result, refused("invalid-contribution-payload", entry("incompatible", 1, revision, payload)));
    deepEqual(calls, ["legacy", revision === 1 ? "legacy" : "next"]);
  }
});

test("point revisions and operations cannot borrow another tuple's supported contract revision", () => {
  const calls: string[] = [];
  const points = owners(calls);
  const first = points.at(0)!;
  const next = first.contracts.at(0)!;
  const legacy = first.contracts.at(1)!;
  const split = { ...first, contracts: [legacy, { ...next, operation: "observe" as const }] };
  deepEqual(matchPointContributions([entry("prefix"), entry("wrong-operation-revision", 1, 2)], [split]),
    refused("unsupported-required-revision", entry("wrong-operation-revision", 1, 2)));
  const optional = matchPointContributions([{ ...entry("optional", 1, 2), required: false }], [split]);
  ok(optional.ok);
  deepEqual(optional.selected, []);
  equal(optional.omitted.at(0)?.reason, "unsupported-revision");
  const differentContract = { ...split, contracts: [legacy,
    { ...next, id: "document/observation", operation: "observe" as const }] };
  deepEqual(matchPointContributions([{ ...entry("crossed"), contract: { id: "document/observation", revision: 2 },
    required: false }], [differentContract]), refused("unsupported-operation-contract", { ...entry("crossed"), contract: { id: "document/observation", revision: 2 } }));
  deepEqual(matchPointContributions([{ ...entry("wrong-point-operation", 2, 2), required: false }], points),
    refused("unsupported-point-operation", entry("wrong-point-operation", 2, 2)));
  deepEqual(matchPointContributions([entry("wrong-point-payload", 2, 1, { text: "Hello" }, "replace")], points),
    refused("unsupported-required-revision", entry("wrong-point-payload", 2, 1, { text: "Hello" }, "replace")));
  equal(calls.length, 0);
});

test("all listed revisions consume the original aggregate owner and binding budgets", () => {
  const calls: string[] = [];
  const first = owners(calls).at(0)!;
  const legacy = first.contracts.at(1)!;
  const points = Array.from({ length: 64 }, (_, index) => ({ ...first, revision: index + 1, contracts: [legacy] }));
  equal(matchPointContributions([entry("last-point", 64)], points).ok, true);
  deepEqual(matchPointContributions([entry("last-point", 64)], [...points, { ...first, revision: 65, contracts: [legacy] }]),
    { ok: false, reason: "invalid-owner-points" });
  const bindings = Array.from({ length: 64 }, (_, index) => ({ ...legacy, revision: index + 1 }));
  equal(matchPointContributions([entry("last-binding", 1, 64)], [{ ...first, contracts: bindings }]).ok, true);
  deepEqual(matchPointContributions([entry("last-binding", 1, 64)],
    [{ ...first, contracts: [...bindings, { ...legacy, revision: 65 }] }]), { ok: false, reason: "invalid-owner-points" });
  equal(calls.length, 2);
});
