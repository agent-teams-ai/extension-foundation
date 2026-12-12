import type { CompatibilityResult, OperationContract, OwnerContract, SelectedContribution } from "@extension-foundation/core";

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
