import { contributionsForBinding, matchPointContributions, type PointContribution, type CompatibilityResult, type OperationContract,
  type OwnerContract, type OwnerExtensionPoint, type PointCompatibilityResult, type SelectedContribution } from "@extension-foundation/core";

interface Label { readonly text: string }
interface Budget { readonly amount: number }

export function checkSelected(value: SelectedContribution<Label | Budget>): void {
  // @ts-expect-error selected contribution metadata is readonly.
  value.revision = 2;
  // @ts-expect-error an owner union does not narrow by an arbitrary string id.
  const label: Label = value.payload;
  void label;
}

export function checkResult(result: CompatibilityResult<Label>): void {
  // @ts-expect-error failed decisions expose no selected prefix.
  result.selected;
  if (result.ok) {
    // @ts-expect-error successful contribution lists are readonly.
    result.selected.push({ id: "x", contract: "owner/label", revision: 1, required: true, payload: { text: "x" } });
  }
}

export const invalid: OwnerContract<Label> = {
  id: "owner/label", revision: 1,
  // @ts-expect-error owner predicates are synchronous and cannot return promises.
  validate: async (_value: unknown) => true,
};

const receiverPredicate = function(this: { expected: string }, value: unknown): value is Label {
  return typeof value === "object" && value !== null && "text" in value && value.text === this.expected;
};
// @ts-expect-error A v1 owner must bind its required receiver before supplying the predicate.
const receiverOwner: OwnerContract<Label>["validate"] = receiverPredicate;
// @ts-expect-error The same receiver-free predicate contract applies to schema-2 operation bindings.
const receiverOperation: OperationContract<Label>["validate"] = receiverPredicate;
void receiverOwner;
void receiverOperation;

export function checkPointInference(label: OwnerExtensionPoint<Label>, budget: OwnerExtensionPoint<Budget>): void {
  const points = [label, budget] as const;
  const inferred = matchPointContributions([], points);
  if (inferred.ok) {
    for (const entry of inferred.selected) {
      const payload: Label | Budget = entry.payload;
      if ("text" in payload) payload.text.toUpperCase();
      else payload.amount.toFixed();
      // @ts-expect-error unrelated owners still require payload narrowing.
      const wrong: Label = entry.payload;
      if (entry.extensionPoint.id === "owner/label") {
        // @ts-expect-error a string point identity is not a typed payload discriminant.
        const assumed: Label = entry.payload;
        void assumed;
      }
      void wrong;
    }
  }
  const explicit: PointCompatibilityResult<Label | Budget> = matchPointContributions<Label | Budget>([], points);
  const ordinaryArray: PointCompatibilityResult<Label | Budget> = matchPointContributions([], [label, budget]);
  const priorOwners: readonly OwnerExtensionPoint<Label | Budget>[] = points;
  const priorArray: PointCompatibilityResult<Label | Budget> = matchPointContributions([], priorOwners);
  // @ts-expect-error an explicit narrow payload cannot include another feature's settings.
  matchPointContributions<Label>([], points);
  const erased: readonly OwnerExtensionPoint<unknown>[] = points;
  const unknownResult = matchPointContributions([], erased);
  if (unknownResult.ok) {
    // @ts-expect-error erased owners cannot recover unknown payload evidence.
    const invented: Label | Budget = unknownResult.selected[0]!.payload;
    void invented;
  }
  void [explicit, ordinaryArray, priorArray];
}

/** A literal owner tuple keeps the correlation; a widened or erased input does not recover it. */
export function checkBindingProjection(input: unknown): void {
  const label = { id: "owner/label", revision: 1, contracts: [{
    operation: "add", id: "owner/label-settings", revision: 1,
    validate: (value: unknown): value is Label => typeof value === "object" && value !== null &&
      "text" in value && typeof value.text === "string",
  }] } as const satisfies OwnerExtensionPoint<Label>;
  const budget = { id: "owner/budget", revision: 2, contracts: [{
    operation: "observe", id: "owner/budget-settings", revision: 3,
    validate: (value: unknown): value is Budget => typeof value === "object" && value !== null &&
      "amount" in value && typeof value.amount === "number",
  }] } as const satisfies OwnerExtensionPoint<Budget>;
  const result = matchPointContributions(input, [label, budget]);
  if (!result.ok) return;
  const labels = contributionsForBinding(result.selected, label, label.contracts[0]);
  const budgets = contributionsForBinding(result.selected, budget, budget.contracts[0]);
  const text: string = labels[0]!.payload.text;
  const amount: number = budgets[0]!.payload.amount;
  // @ts-expect-error a different binding cannot supply this payload
  labels[0]!.payload.amount;
  // @ts-expect-error a different binding cannot supply this payload
  budgets[0]!.payload.text;
  // @ts-expect-error projections preserve readonly metadata
  labels[0]!.extensionPoint.id = "owner/budget";
  // @ts-expect-error a projection is a readonly collection
  labels.push(labels[0]!);
  const absent: readonly never[] = contributionsForBinding(result.selected, label, budget.contracts[0]);
  const erased: readonly PointContribution[] = result.selected;
  const uncertain = contributionsForBinding(erased, label, label.contracts[0]);
  // @ts-expect-error a string lookup does not create proof from unknown metadata
  uncertain[0]!.payload.text;
  const widened: readonly OwnerExtensionPoint<Label | Budget>[] = [label, budget];
  const broad = matchPointContributions(input, widened);
  if (broad.ok) {
    // @ts-expect-error widened owner declarations retain the union
    contributionsForBinding(broad.selected, label, label.contracts[0])[0]!.payload.text;
  }
  const explicit = matchPointContributions<Label | Budget>(input, [label, budget]);
  if (explicit.ok) {
    // @ts-expect-error explicit legacy generic does not invent a correlation
    contributionsForBinding(explicit.selected, label, label.contracts[0])[0]!.payload.text;
  }
  void [text, amount, absent];
}
