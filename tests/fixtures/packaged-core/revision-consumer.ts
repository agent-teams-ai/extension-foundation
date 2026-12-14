import { contributionsForBinding, matchPointContributions, type OwnerExtensionPoint, type PointContribution } from "@extension-foundation/core";

interface OldBudget { readonly ceiling: number }
interface NewBudget { readonly capacity: number; readonly reserved: number }
type Budget = OldBudget | NewBudget;
const record = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const amount = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= 0 && value <= 64;

/** Independently installed owner: revisions describe different actual payload shapes. */
export function observe() {
  let validations = 0;
  const old = { operation: "add" as const, id: "queue/budget", revision: 1,
    validate(value: unknown): value is OldBudget {
      validations++;
      return record(value) && Object.keys(value).join(",") === "ceiling" && amount(value.ceiling);
    } } as const;
  const next = { operation: "add" as const, id: "queue/budget", revision: 2,
    validate(value: unknown): value is NewBudget {
      validations++;
      return record(value) && Object.keys(value).sort().join(",") === "capacity,reserved" &&
        amount(value.capacity) && amount(value.reserved) && value.reserved <= value.capacity;
    } } as const;
  const owners = [
    { id: "queue/admission", revision: 1, contracts: [next, old] },
    { id: "queue/admission", revision: 2, contracts: [{ ...next, operation: "replace" }] },
  ] as const satisfies readonly OwnerExtensionPoint<Budget>[];
  const legacy: PointContribution<Budget> = { schemaVersion: 2, id: "old/queue",
    extensionPoint: { id: "queue/admission", revision: 1 }, contract: { id: "queue/budget", revision: 1 },
    operation: "add", required: true, payload: { ceiling: 7 } };
  const modern: PointContribution<Budget> = { ...legacy, id: "new/queue",
    contract: { id: "queue/budget", revision: 2 }, payload: { capacity: 8, reserved: 2 } };
  const remaining = (payload: Budget) => ("ceiling" in payload ? payload.ceiling : payload.capacity - payload.reserved) - 3;
  const before = matchPointContributions([legacy], [{ ...owners[0]!, contracts: [old] }]);
  const mixed = matchPointContributions([legacy, modern], owners);
  const replacement = matchPointContributions([{ ...modern, operation: "replace", extensionPoint: {
    id: "queue/admission", revision: 2,
  } }], owners);
  if (!before.ok || !mixed.ok || !replacement.ok) throw new Error("Explicit supported revisions must coexist");
  const count = validations;
  const oldRows = contributionsForBinding(mixed.selected, owners[0], old);
  const newRows = contributionsForBinding(mixed.selected, owners[0], next);
  const replacedRows = contributionsForBinding(replacement.selected, owners[1], owners[1].contracts[0]);
  const projected = [oldRows[0]!.payload.ceiling - 3,
    newRows[0]!.payload.capacity - newRows[0]!.payload.reserved - 3,
    replacedRows[0]!.payload.capacity - replacedRows[0]!.payload.reserved - 3];
  const crossPoint = contributionsForBinding(mixed.selected, owners[1], next).length;
  const projectionValidationCalls = validations - count;
  const incompatible = matchPointContributions([legacy, { ...modern, contract: { id: "queue/budget", revision: 3 } }], owners);
  const unsupportedPoint = matchPointContributions([legacy, { ...modern, extensionPoint: {
    id: "queue/admission", revision: 3,
  } }], owners);
  if (incompatible.ok || unsupportedPoint.ok) throw new Error("An unlisted revision must refuse");
  return {
    oldBeforeUpgrade: remaining(before.selected[0]!.payload),
    oldAndNewAfterUpgrade: mixed.selected.map(({ payload }) => remaining(payload)),
    newPointRevision: remaining(replacement.selected[0]!.payload),
    incompatible: incompatible.reason, unsupportedPoint: unsupportedPoint.reason,
    preflightCallsOnRefusal: validations - count,
    noSelectedPrefix: !("selected" in incompatible) && !("selected" in unsupportedPoint),
    projected, crossPoint, projectionValidationCalls,
  };
}
