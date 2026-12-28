import { deepEqual, equal, ok, throws } from "node:assert/strict";
import test from "node:test";
import { matchPointContributions } from "../../../src/features/contributions/index.ts";
import type {
  ContributionOperation,
  OperationContract,
  OwnerExtensionPoint,
  PointContribution,
} from "../../../src/features/contributions/index.ts";

interface Title { readonly text: string }
const record = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const validateTitle = (value: unknown): value is Title =>
  record(value) && Object.keys(value).length === 1 && typeof value.text === "string" && value.text.length > 0;
const operations: readonly ContributionOperation[] = ["add", "observe", "decorate", "replace"];
const point: OwnerExtensionPoint<Title> = {
  id: "document/actions", revision: 1,
  contracts: operations.map(operation => ({ operation, id: `document/${operation}-settings`, revision: 2, validate: validateTitle })),
};
const entry = (operation: ContributionOperation = "add", id = `document/${operation}`): PointContribution<Title> => ({
  schemaVersion: 2, id, extensionPoint: { id: "document/actions", revision: 1 },
  contract: { id: `document/${operation}-settings`, revision: 2 }, operation,
  required: true, payload: { text: "hello" },
});
const invalid = { ok: false, reason: "invalid-contribution-carrier" };
const refused = (reason: string, { id, extensionPoint, contract, operation }: PointContribution) =>
  ({ ok: false, reason, contribution: { id, extensionPoint, contract, operation } });

test("four operation bindings preserve owner payloads and declaration order without choosing execution policy", () => {
  interface Capacity { readonly slots: number }
  const capacity: OwnerExtensionPoint<Capacity> = { id: "scheduler/quotas", revision: 3, contracts: [{
    operation: "add", id: "scheduler/capacity", revision: 7,
    validate: (value): value is Capacity => record(value) && Object.keys(value).length === 1 &&
      typeof value.slots === "number" && Number.isInteger(value.slots) && value.slots > 0,
  }] };
  const quota = { ...entry("add", "scheduler/parallel"), extensionPoint: { id: "scheduler/quotas", revision: 3 },
    contract: { id: "scheduler/capacity", revision: 7 }, payload: { slots: 4 } };
  const owners: readonly OwnerExtensionPoint<Title | Capacity>[] = [capacity, point];
  const input = [entry("replace"), quota, entry("observe"), entry("add"), entry("decorate")];
  const result = matchPointContributions(input, owners);
  ok(result.ok);
  deepEqual(result.selected.map(value => value.id),
    ["document/replace", "scheduler/parallel", "document/observe", "document/add", "document/decorate"]);
  deepEqual(result.selected.map(({ payload }) => "text" in payload ? payload.text.toUpperCase() : payload.slots - 1),
    ["HELLO", 3, "HELLO", "HELLO", "HELLO"]);
  deepEqual(result.omitted, []);
  deepEqual(matchPointContributions(input, [...owners].reverse()), result);
  // @ts-expect-error A caller must narrow the independent owners' payload union.
  const wrong: Title = result.selected.at(0)!.payload;
  void wrong;
});

test("operation and payload contract are one binding, including optional cross-operation requests", () => {
  let calls = 0;
  const observed: OwnerExtensionPoint<Title> = { ...point, contracts: point.contracts.map(contract => ({ ...contract,
    validate: (value): value is Title => { calls += 1; return validateTitle(value); },
  })) };
  for (const required of [true, false]) {
    const crossed = { ...entry("observe"), contract: entry("add").contract, required };
    deepEqual(matchPointContributions([entry("replace"), crossed], [observed]),
      refused("unsupported-operation-contract", crossed));
  }
  const addOnly = { ...observed, contracts: observed.contracts.filter(value => value.operation === "add") };
  deepEqual(matchPointContributions([{ ...entry("observe"), required: false }], [addOnly]),
    refused("unsupported-point-operation", entry("observe")));
  const optionalUnknown = { ...entry(), required: false, contract: { id: "absent/contract", revision: 1 } };
  const omitted = matchPointContributions([optionalUnknown], [observed]);
  deepEqual(omitted, { ok: true, selected: [], omitted: [{
    id: "document/add", extensionPoint: { id: "document/actions", revision: 1 },
    contract: { id: "absent/contract", revision: 1 }, operation: "add", reason: "unknown-contract",
  }] });
  equal(calls, 0);

  const explicitlyShared = { ...point, contracts: [...point.contracts, {
    ...point.contracts.at(0)!, operation: "observe" as const,
  }] };
  equal(matchPointContributions([{ ...entry("observe"), contract: entry("add").contract }], [explicitlyShared]).ok, true);
});

test("point and contract absence or exact revision mismatch remain distinct and optional omissions stay ordered", () => {
  const absentPoint = { ...entry("add", "optional/point"), extensionPoint: { id: "absent/point", revision: 1 } };
  const pointRevision = { ...entry("add", "optional/point-revision"), extensionPoint: { id: point.id, revision: 2 } };
  const absentContract = { ...entry("add", "optional/contract"), contract: { id: "absent/contract", revision: 1 } };
  const contractRevision = { ...entry("add", "optional/contract-revision"), contract: { id: "document/add-settings", revision: 3 } };
  for (const [candidate, reason] of [
    [absentPoint, "unknown-required-point"], [pointRevision, "unsupported-required-point-revision"],
    [absentContract, "unknown-required-contract"], [contractRevision, "unsupported-required-revision"],
  ] as const) {
    deepEqual(matchPointContributions([entry("replace"), candidate], [point]), refused(reason, candidate));
  }
  const result = matchPointContributions([absentContract, entry("replace"), absentPoint, contractRevision, pointRevision]
    .map(value => ({ ...value, required: value.id === "document/replace" })), [point]);
  ok(result.ok);
  deepEqual(result.selected.map(value => value.id), ["document/replace"]);
  deepEqual(result.omitted.map(value => [value.id, value.reason]), [
    ["optional/contract", "unknown-contract"], ["optional/point", "unknown-point"],
    ["optional/contract-revision", "unsupported-revision"], ["optional/point-revision", "unsupported-point-revision"],
  ]);
  equal(Object.isFrozen(result.omitted.at(0)), true);
  equal(Object.isFrozen(result.omitted.at(0)!.extensionPoint), true);
  const none = matchPointContributions([{ ...entry(), required: false }], []);
  ok(none.ok);
  deepEqual(none.selected, []);
});

test("the complete batch binds before payload callbacks and no failure exposes an executable prefix", () => {
  let callbacks = 0;
  const observed = { ...point, contracts: point.contracts.map(contract => ({ ...contract,
    validate: (value: unknown): value is Title => { callbacks += 1; return validateTitle(value); },
  })) };
  deepEqual(matchPointContributions([entry("add"), { ...entry("observe"), contract: { id: "absent/contract", revision: 1 } }], [observed]),
    refused("unknown-required-contract", { ...entry("observe"), contract: { id: "absent/contract", revision: 1 } }));
  equal(callbacks, 0);
  deepEqual(matchPointContributions([entry(), { ...entry("observe"), id: entry().id, required: false,
    extensionPoint: { id: "absent/point", revision: 1 } }], [observed]),
  { ok: false, reason: "duplicate-contribution-identity" });
  equal(callbacks, 0);
  const effects: string[] = [];
  const result = matchPointContributions([entry(), { ...entry("observe"), required: false, payload: { text: 42 } }], [observed]);
  if (result.ok) effects.push(...result.selected.map(value => value.id));
  deepEqual(result, refused("invalid-contribution-payload", entry("observe")));
  deepEqual(effects, []);
});

test("metadata and owner bindings are captured before a validator can mutate later inputs", () => {
  const later = { ...entry("observe"), extensionPoint: { id: point.id, revision: 1 }, payload: { text: "original" } };
  const changed = { ...point.contracts.at(1)! };
  const first: OperationContract<Title> = { ...point.contracts.at(0)!, validate: (value): value is Title => {
    later.extensionPoint.revision = 99;
    later.payload.text = "changed";
    changed.id = "other/contract";
    changed.operation = "replace";
    changed.validate = (_value): _value is Title => false;
    return validateTitle(value);
  } };
  const result = matchPointContributions([entry(), later], [{ ...point, contracts: [first, changed] }]);
  ok(result.ok);
  later.extensionPoint.revision = 100;
  later.payload.text = "changed after matching";
  deepEqual(result.selected.at(1), { ...entry("observe"), payload: { text: "original" } });
  equal(Object.isFrozen(result), true);
  equal(Object.isFrozen(result.selected), true);
  equal(Object.isFrozen(result.selected.at(1)!.payload), true);
  equal(Object.isFrozen(result.selected.at(1)!.contract), true);
  throws(() => Object.assign(result.selected.at(1)!.payload, { text: "too late" }), TypeError);
});

test("invalid owner configuration refuses before validators, including getters, duplicate tuples and aggregate bounds", () => {
  let calls = 0;
  const counted = { ...point.contracts.at(0)!, validate: (value: unknown): value is Title => { calls += 1; return validateTitle(value); } };
  const valid = { ...point, contracts: [counted] };
  const malformed: readonly unknown[] = [
    null, {}, [null], [valid, valid], [{ ...valid, id: "bare" }], [{ ...valid, revision: 0 }],
    [{ ...valid, contracts: [] }], [{ ...valid, contracts: [counted, counted] }],
    [{ ...valid, contracts: [{ ...counted, operation: "remove" }] }],
    [{ ...valid, contracts: [{ ...counted, id: "bare" }] }],
    [{ ...valid, contracts: [{ ...counted, revision: Number.MAX_SAFE_INTEGER + 1 }] }],
    [{ ...valid, contracts: [{ ...counted, validate: null }] }], new Array(1),
  ];
  for (const owners of malformed) deepEqual(matchPointContributions([entry()], owners as readonly OwnerExtensionPoint<Title>[]),
    { ok: false, reason: "invalid-owner-points" });
  const accessor = Object.defineProperty({ ...counted }, "validate", { get() { calls += 1; return validateTitle; } });
  deepEqual(matchPointContributions([entry()], [{ ...valid, contracts: [accessor] }]),
    { ok: false, reason: "invalid-owner-points" });
  const sixtyFour = Array.from({ length: 64 }, (_, index) => ({ ...valid, id: `owner/point-${index}` }));
  const unknownOptional = { ...entry(), required: false };
  equal(matchPointContributions([unknownOptional], sixtyFour).ok, true);
  deepEqual(matchPointContributions([unknownOptional], [...sixtyFour, { ...valid, id: "owner/extra" }]),
    { ok: false, reason: "invalid-owner-points" });
  const sixtyFourBindings = Array.from({ length: 64 }, (_, index) => ({ ...counted, id: `owner/contract-${index}` }));
  equal(matchPointContributions([unknownOptional], [{ ...valid, contracts: sixtyFourBindings }]).ok, true);
  deepEqual(matchPointContributions([unknownOptional], [{ ...valid, contracts: sixtyFourBindings }, { ...valid, id: "other/point" }]),
    { ok: false, reason: "invalid-owner-points" });
  equal(calls, 0);
});

test("throwing, mutating or non-boolean trusted validators fail with the bounded result", () => {
  for (const validate of [() => { throw new Error("owner failure"); }, () => "yes", () => Promise.resolve(true), () => undefined]) {
    let prefixCalls = 0;
    const first = { ...point.contracts.at(0)!, validate: (value: unknown): value is Title => {
      prefixCalls += 1;
      return validateTitle(value);
    } };
    const binding = { ...point.contracts.at(1)! };
    Object.defineProperty(binding, "validate", { value: validate });
    deepEqual(matchPointContributions([entry(), entry("observe")], [{ ...point, contracts: [first, binding] }]),
      refused("invalid-owner-validator", entry("observe")));
    equal(prefixCalls, 1);
  }
  const mutating: OperationContract<Title> = { ...point.contracts.at(0)!, validate: (value): value is Title => {
    if (record(value)) value.text = "changed";
    return validateTitle(value);
  } };
  deepEqual(matchPointContributions([entry()], [{ ...point, contracts: [mutating] }]),
    refused("invalid-owner-validator", entry()));
});

test("matching reuses the exact decoded metadata budget without a synthetic wrapper", () => {
  let calls = 0;
  const any: OwnerExtensionPoint<unknown> = { ...point, contracts: [{ ...point.contracts.at(0)!,
    validate: (_value): _value is unknown => { calls += 1; return true; },
  }] };
  const withPayload = (payload: unknown) => [{ ...entry(), payload }];
  // One list + one envelope + its fields/references + payload array = 13 nodes.
  equal(matchPointContributions(withPayload(Array.from({ length: 2_035 }, () => null)), [any]).ok, true);
  deepEqual(matchPointContributions(withPayload(Array.from({ length: 2_036 }, () => null)), [any]), invalid);
  let nested: unknown = null;
  for (let index = 0; index < 14; index += 1) nested = [nested];
  equal(matchPointContributions(withPayload(nested), [any]).ok, true);
  deepEqual(matchPointContributions(withPayload([nested]), [any]), invalid);
  const sixtyFour = Array.from({ length: 64 }, (_, index) => ({ ...entry("add", `document/item-${index}`), payload: null }));
  equal(matchPointContributions(sixtyFour, [any]).ok, true);
  deepEqual(matchPointContributions([...sixtyFour, entry("add", "document/extra")], [any]), invalid);
  deepEqual(matchPointContributions(withPayload("x".repeat(65_536)), [any]), invalid);
  equal(calls, 66);
});

test("optional malformed JSON metadata and reference shape cannot reach an owner validator", () => {
  let calls = 0;
  const any: OwnerExtensionPoint<unknown> = { ...point, contracts: [{ ...point.contracts.at(0)!,
    validate: (_value): _value is unknown => { calls += 1; return true; },
  }] };
  const accessor = Object.defineProperty({}, "text", { enumerable: true, get() { calls += 1; return "hidden"; } });
  const circular: Record<string, unknown> = {}; circular.self = circular;
  for (const payload of [undefined, NaN, Infinity, 1n, new Date(), accessor, circular, new Array(1)]) {
    deepEqual(matchPointContributions([{ ...entry(), required: false, payload }], [any]), invalid);
  }
  for (const patch of [
    { schemaVersion: 1 }, { id: "../escape" }, { id: "x".repeat(129) }, { operation: "remove" },
    { extensionPoint: { id: "bare", revision: 1 } }, { extensionPoint: { id: point.id, revision: 0 } },
    { contract: { id: "document/add-settings", revision: 2, grant: true } },
    { contract: { id: "document/add-settings", revision: 1.5 } }, { required: "false" }, { executable: "plugin.js" },
  ]) deepEqual(matchPointContributions([{ ...entry(), required: false, ...patch }], [any]), invalid);
  for (const input of [null, {}, [], "[]"]) deepEqual(matchPointContributions(input, [any]), invalid);
  equal(calls, 0);
});

test("entry refusal exposes only captured identity, not payload or validator exceptions", () => {
  for (const id of ["document/first", "document/second"]) {
    const candidate = { ...entry("add", id), payload: { secret: "not diagnostic data" } };
    const failure = matchPointContributions([candidate], [point]);
    deepEqual(failure, refused("invalid-contribution-payload", candidate));
    ok(!failure.ok && failure.reason === "invalid-contribution-payload");
    equal(Object.isFrozen(failure.contribution), true);
    equal(Object.isFrozen(failure.contribution.extensionPoint), true);
    equal(Object.isFrozen(failure.contribution.contract), true);
    equal("selected" in failure, false);
  }
  const malformed = matchPointContributions([{ ...entry(), id: "../unsafe" }], [point]);
  deepEqual(malformed, invalid);
  equal("contribution" in malformed, false);
  const throwing = { ...point, contracts: [{ ...point.contracts.at(0)!, validate: (_value: unknown): _value is Title => {
    throw new Error("private exception");
  } }] };
  deepEqual(matchPointContributions([entry()], [throwing]), refused("invalid-owner-validator", entry()));
});
