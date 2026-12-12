import { matchPointContributions, type CompatibilityResult, type OperationContract,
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
