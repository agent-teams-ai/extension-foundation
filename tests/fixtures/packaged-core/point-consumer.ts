import { matchPointContributions, type OwnerExtensionPoint, type PointContribution } from "@extension-foundation/core";

interface Label { readonly label: string }
interface Limit { readonly limit: number }
type Settings = Label | Limit;

export function observe() {
  let validatorCalls = 0;
  const label = (value: unknown): value is Settings => {
    validatorCalls += 1;
    return typeof value === "object" && value !== null && Object.keys(value).length === 1 &&
      "label" in value && typeof value.label === "string";
  };
  const limit = (value: unknown): value is Settings => {
    validatorCalls += 1;
    return typeof value === "object" && value !== null && Object.keys(value).length === 1 &&
      "limit" in value && typeof value.limit === "number" && Number.isSafeInteger(value.limit) && value.limit > 0;
  };
  const point: OwnerExtensionPoint<Settings> = {
    id: "document/review", revision: 1,
    contracts: [
      { operation: "add", id: "document/output-limit", revision: 1, validate: limit },
      { operation: "observe", id: "document/outcome-label", revision: 1, validate: label },
      { operation: "decorate", id: "document/invocation-label", revision: 1, validate: label },
      { operation: "replace", id: "document/renderer-label", revision: 1, validate: label },
    ],
  };
  const metadata: PointContribution<Settings>[] = point.contracts.map(binding => ({
    schemaVersion: 2, id: `plugin/${binding.operation}`, extensionPoint: { id: point.id, revision: 1 },
    contract: { id: binding.id, revision: binding.revision }, operation: binding.operation, required: true,
    payload: binding.operation === "add" ? { limit: 80 } : { label: binding.operation },
  }));
  const compatible = matchPointContributions(metadata, [point]);
  if (!compatible.ok) throw new Error(compatible.reason);
  const first = metadata[0]!;
  const before = validatorCalls;
  const swapped = matchPointContributions([
    ...metadata, { ...first, id: "plugin/swapped", operation: "observe", required: false },
  ], [point]);
  const rejectedBeforePredicates = validatorCalls === before;
  const unsupported = matchPointContributions([{ ...first, extensionPoint: { id: point.id, revision: 2 } }], [point]);
  const absent = matchPointContributions([
    { ...first, extensionPoint: { id: "future/review", revision: 1 }, required: false },
  ], [point]);
  if (swapped.ok || unsupported.ok || !absent.ok) throw new Error("Installed refusal contract changed");
  return {
    operations: compatible.selected.map(entry => entry.operation),
    values: compatible.selected.map(({ payload }) => "limit" in payload ? payload.limit : payload.label),
    frozen: Object.isFrozen(compatible.selected) && compatible.selected.every(entry =>
      Object.isFrozen(entry) && Object.isFrozen(entry.payload)),
    swappedOptional: swapped.reason, rejectedBeforePredicates,
    unsupportedRequired: unsupported.reason,
    omittedUnknownPoint: absent.omitted.map(entry => entry.reason),
  };
}
