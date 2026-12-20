import { createPointContribution, contributionsForBinding, matchPointContributions, type PointContribution, type PointContributionFor, type OperationContract,
  type OwnerContract, type OwnerExtensionPoint, type PointCompatibilityResult, type SelectedPointContribution } from "@extension-foundation/core";

interface Label { readonly text: string }
interface Budget { readonly amount: number }

export function checkSelected(value: SelectedPointContribution<Label | Budget>): void {
  // @ts-expect-error selected contribution metadata is readonly.
  value.extensionPoint.revision = 2;
  // @ts-expect-error an owner union does not narrow by an arbitrary string id.
  const label: Label = value.payload;
  void label;
}

export function checkResult(result: PointCompatibilityResult<Label>): void {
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
// @ts-expect-error An owner must bind its required receiver before supplying the predicate.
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

/** A mutable author DTO remains writable until the owner admits a detached snapshot. */
export function checkFrozenPayload(input: unknown): void {
  interface Settings { nested: { names: string[] }; tuple: [string, number] }
  const validate = (value: unknown): value is Settings => typeof value === "object" && value !== null &&
    "nested" in value && typeof value.nested === "object" && value.nested !== null &&
    "names" in value.nested && Array.isArray(value.nested.names) &&
    value.nested.names.every(name => typeof name === "string") &&
    "tuple" in value && Array.isArray(value.tuple) && value.tuple.length === 2 &&
    typeof value.tuple[0] === "string" && typeof value.tuple[1] === "number";
  const point = { id: "owner/settings", revision: 1, contracts: [{
    id: "owner/nested", revision: 1, operation: "add", validate,
  }] } as const satisfies OwnerExtensionPoint<Settings>;
  const author: PointContribution<Settings> = { schemaVersion: 2, id: "plugin/settings",
    extensionPoint: { id: point.id, revision: point.revision },
    contract: { id: point.contracts[0].id, revision: 1 }, operation: "add", required: true,
    payload: { nested: { names: ["review"] }, tuple: ["review", 1] } };
  author.payload.nested.names.push("export");
  const result = matchPointContributions(input, [point]);
  if (result.ok) {
    const payload = contributionsForBinding(result.selected, point, point.contracts[0])[0]!.payload;
    const names: readonly string[] = payload.nested.names;
    const tuple: readonly [string, number] = payload.tuple;
    // @ts-expect-error the accepted nested array is frozen
    payload.nested.names.push("mutate");
    // @ts-expect-error the accepted nested property is frozen
    payload.nested.names = [];
    // @ts-expect-error tuple positions are also readonly
    payload.tuple[1] = 2;
    void [names, tuple];
  } else if (result.reason === "invalid-contribution-payload") {
    const id: string = result.contribution.id;
    // @ts-expect-error diagnostic attribution never includes payload
    result.contribution.payload;
    void id;
  } else if (result.reason === "invalid-contribution-carrier") {
    const absent: undefined = result.contribution;
    void absent;
  }
  const broad = matchPointContributions<Settings>(input, [point]);
  if (broad.ok) {
    // @ts-expect-error explicit payload generic has the same immutable snapshot
    broad.selected[0]!.payload.nested.names.push("mutate");
  }
}

/** Authors derive the carrier from the real owner tuples, not a hand-written union. */
export function checkAuthoredBindings(): void {
  interface Labels { names: string[] }
  const label = { id: "author/label", revision: 1, contracts: [{
    id: "author/label-settings", revision: 2, operation: "add",
    validate: (value: unknown): value is Labels => typeof value === "object" && value !== null &&
      "names" in value && Array.isArray(value.names) && value.names.every(name => typeof name === "string"),
  }, {
    id: "author/label-budget", revision: 3, operation: "observe",
    validate: (value: unknown): value is Budget => typeof value === "object" && value !== null &&
      "amount" in value && typeof value.amount === "number",
  }] } as const satisfies OwnerExtensionPoint<unknown>;
  const quota = { id: "author/quota", revision: 4, contracts: [{
    id: "author/quota-settings", revision: 1, operation: "replace",
    validate: (value: unknown): value is Budget => typeof value === "object" && value !== null &&
      "amount" in value && typeof value.amount === "number",
  }] } as const satisfies OwnerExtensionPoint<Budget>;
  const created = createPointContribution(label, label.contracts[0], { id: "plugin/created", payload: { names: ["review"] } });
  const createdText: string = created.payload.names[0]!;
  const required: boolean = created.required;
  // @ts-expect-error the real binding requires names, not amount.
  createPointContribution(label, label.contracts[0], { id: "plugin/wrong", payload: { amount: 1 } });
  // @ts-expect-error a foreign owner's binding cannot be used for this point.
  createPointContribution(label, quota.contracts[0], { id: "plugin/foreign", payload: { amount: 1 } });
  // @ts-expect-error generated references are not caller inputs.
  createPointContribution(label, label.contracts[0], { id: "plugin/identity", payload: { names: [] }, operation: "replace" });
  void [createdText, required];
  const author: PointContributionFor<typeof label> = {
    schemaVersion: 2, id: "plugin/labels", extensionPoint: { id: label.id, revision: label.revision },
    contract: { id: label.contracts[0].id, revision: label.contracts[0].revision },
    operation: "add", required: true, payload: { names: ["review"] },
  };
  author.payload.names.push("export");
  // The general carrier still supports arbitrary metadata before admission.
  const broad: PointContribution<Labels> = { ...author, contract: { id: "author/label-budget", revision: 3 }, operation: "observe" };
  // @ts-expect-error the same payload cannot claim another exact operation contract.
  const wrongPayload: PointContributionFor<typeof label> = { ...author, contract: { id: "author/label-budget", revision: 3 }, operation: "observe" };
  // @ts-expect-error an unsupported contract revision cannot be authored for this tuple.
  const wrongRevision: PointContributionFor<typeof label> = { ...author, contract: { id: "author/label-settings", revision: 3 } };
  // @ts-expect-error the label point does not support this operation.
  const wrongOperation: PointContributionFor<typeof label> = { ...author, operation: "replace" };
  // @ts-expect-error the other owner's binding does not accept the label payload.
  const wrongOwner: PointContributionFor<typeof label | typeof quota> = { ...author,
    extensionPoint: { id: "author/quota", revision: 4 }, contract: { id: "author/quota-settings", revision: 1 }, operation: "replace" };
  const both: readonly PointContributionFor<typeof label | typeof quota>[] = [author,
    { schemaVersion: 2, id: "plugin/quota", extensionPoint: { id: quota.id, revision: quota.revision },
      contract: { id: quota.contracts[0].id, revision: quota.contracts[0].revision }, operation: "replace", required: true, payload: { amount: 8 } }];
  const admitted = matchPointContributions(both, [label, quota]);
  if (admitted.ok) {
    const selected = contributionsForBinding(admitted.selected, label, label.contracts[0])[0]!;
    // @ts-expect-error authored mutability must not survive admission.
    selected.payload.names.push("forbidden");
    const amount: number = contributionsForBinding(admitted.selected, quota, quota.contracts[0])[0]!.payload.amount;
    void amount;
  }
  const erased: PointContributionFor<OwnerExtensionPoint<unknown>> = broad;
  void [wrongPayload, wrongRevision, wrongOperation, wrongOwner, erased];
}
