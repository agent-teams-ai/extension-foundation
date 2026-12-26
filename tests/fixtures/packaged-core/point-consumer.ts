import { contributionsForBinding, matchPointContributions, snapshotMetadata, type MetadataValue, type OwnerExtensionPoint, type PointContribution } from "@extension-foundation/core";
import { labelPoint } from "./point-label-owner.js";
import { limitPoint } from "./point-limit-owner.js";

interface Label { readonly label: string }
interface Limit { readonly limit: number }

export function observe() {
  let validatorCalls = 0;
  const label = (value: unknown): value is Label => {
    validatorCalls += 1;
    return typeof value === "object" && value !== null && Object.keys(value).length === 1 &&
      "label" in value && typeof value.label === "string";
  };
  const limit = (value: unknown): value is Limit => {
    validatorCalls += 1;
    return typeof value === "object" && value !== null && Object.keys(value).length === 1 &&
      "limit" in value && typeof value.limit === "number" && Number.isSafeInteger(value.limit) && value.limit > 0;
  };
  const point = {
    id: "document/review", revision: 1,
    contracts: [
      { operation: "add", id: "document/output-limit", revision: 1, validate: limit },
      { operation: "observe", id: "document/outcome-label", revision: 1, validate: label },
      { operation: "decorate", id: "document/invocation-label", revision: 1, validate: label },
      { operation: "replace", id: "document/renderer-label", revision: 1, validate: label },
    ],
  } as const satisfies OwnerExtensionPoint<unknown>;
  const metadata: PointContribution[] = point.contracts.map(binding => ({
    schemaVersion: 2, id: `plugin/${binding.operation}`, extensionPoint: { id: point.id, revision: 1 },
    contract: { id: binding.id, revision: binding.revision }, operation: binding.operation, required: true,
    payload: binding.operation === "add" ? { limit: 80 } : { label: binding.operation },
  }));
  const inert: MetadataValue = snapshotMetadata(metadata);
  const compatible = matchPointContributions(inert, [point]);
  if (!compatible.ok) throw new Error(compatible.reason);
  const projectionStart = validatorCalls;
  const projectedLimit = contributionsForBinding(compatible.selected, point, point.contracts[0]);
  const projectedLabel = contributionsForBinding(compatible.selected, point, point.contracts[1]);
  const absentBinding = contributionsForBinding(compatible.selected, point, { ...point.contracts[0], revision: 2 });
  const projection = { limit: projectedLimit[0]!.payload.limit, label: projectedLabel[0]!.payload.label,
    absent: absentBinding.length, validatorCalls: validatorCalls - projectionStart,
    frozen: Object.isFrozen(projectedLimit), sameRow: projectedLimit[0] === compatible.selected[0] };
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
  // Each feature exports only its own point; the project root needs no shared payload union.
  const independentOwners = [labelPoint, limitPoint] as const;
  const independent = matchPointContributions(independentOwners.map((owner, index) => ({
    schemaVersion: 2, id: `project/feature-${index}`, extensionPoint: { id: owner.id, revision: owner.revision },
    contract: { id: owner.contracts[0]!.id, revision: owner.contracts[0]!.revision },
    operation: "add", required: true, payload: index === 0 ? { label: "external" } : { limit: 8 },
  })), independentOwners);
  if (!independent.ok) throw new Error(independent.reason);
  const diagnostics = ["plugin/invalid-first", "plugin/invalid-second"].map(id => {
    const failure = matchPointContributions([{ ...first, id, payload: { private: "not diagnostic data" } }], [point]);
    if (failure.ok || failure.reason !== "invalid-contribution-payload") throw new Error("Expected attributed refusal");
    return failure.contribution;
  });
  const malformed = matchPointContributions([{ ...first, id: "../invalid" }], [point]);
  if (malformed.ok) throw new Error("Malformed carrier accepted");
  return {
    snapshotFrozen: Object.isFrozen(inert), snapshotDetached: !Object.is(inert, metadata),
    diagnostics, malformedAttributed: "contribution" in malformed,
    operations: compatible.selected.map(entry => entry.operation),
    values: compatible.selected.map(({ payload }) => "limit" in payload ? payload.limit : payload.label),
    frozen: Object.isFrozen(compatible.selected) && compatible.selected.every(entry =>
      Object.isFrozen(entry) && Object.isFrozen(entry.payload)),
    swappedOptional: swapped.reason, rejectedBeforePredicates,
    unsupportedRequired: unsupported.reason,
    omittedUnknownPoint: absent.omitted.map(entry => entry.reason),
    independentOwnerValues: [
      ...contributionsForBinding(independent.selected, labelPoint, labelPoint.contracts[0]).map(({ payload }) => payload.label.toUpperCase()),
      ...contributionsForBinding(independent.selected, limitPoint, limitPoint.contracts[0]).map(({ payload }) => payload.limit - 2),
    ],
    projection,
  };
}
