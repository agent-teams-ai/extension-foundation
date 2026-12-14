import { contributionLimits } from "./contracts.ts";
import { validId, validRevision } from "./identity.ts";
import { metadataRecord, snapshotMetadata, type MetadataValue } from "./inert-metadata.ts";
import type {
  ContractReference,
  ContributionAtBinding,
  ContributionOperation,
  OmittedPointContribution,
  OperationContract,
  OwnerExtensionPoint,
  PointBatchFailure,
  PointEntryFailure,
  PointCompatibilityResult,
  PointCompatibilityResultFor,
  PointContribution,
} from "./point-contracts.ts";

const validOperation = (value: unknown): value is ContributionOperation =>
  value === "add" || value === "observe" || value === "decorate" || value === "replace";
const refusal = (reason: PointBatchFailure): PointCompatibilityResult<never> =>
  Object.freeze({ ok: false, reason });
const entryRefusal = (reason: PointEntryFailure, entry: PointContribution): PointCompatibilityResult<never> =>
  Object.freeze({ ok: false, reason, contribution: Object.freeze({ id: entry.id,
    extensionPoint: entry.extensionPoint, contract: entry.contract, operation: entry.operation }) });
type PointRevisions<Payload> = ReadonlyMap<string, ReadonlyMap<number, OwnerExtensionPoint<Payload>>>;

/** Read trusted configuration without invoking an accessor or inherited getter. */
function ownValue(value: unknown, name: string): unknown {
  if (typeof value !== "object" || value === null) throw new Error("invalid owner configuration");
  const property = Object.getOwnPropertyDescriptor(value, name);
  if (!property?.enumerable || !("value" in property)) throw new Error("invalid owner field");
  return property.value;
}

function capturePoints<Payload>(points: readonly OwnerExtensionPoint<Payload>[]): PointRevisions<Payload> {
  if (!Array.isArray(points) || points.length > contributionLimits.ownerContracts) {
    throw new Error("invalid point count");
  }
  const count = points.length;
  let remaining = contributionLimits.ownerContracts;
  const captured = new Map<string, Map<number, OwnerExtensionPoint<Payload>>>();
  for (let index = 0; index < count; index += 1) {
    const point = ownValue(points, String(index));
    const id = ownValue(point, "id");
    const revision = ownValue(point, "revision");
    const bindings = ownValue(point, "contracts");
    if (!validId(id, true) || !validRevision(revision) || captured.get(id)?.has(revision) ||
        !Array.isArray(bindings) || bindings.length === 0 || bindings.length > remaining) {
      throw new Error("invalid owner point");
    }
    const bindingCount = bindings.length;
    remaining -= bindingCount;
    const contracts: OperationContract<Payload>[] = [];
    const identities = new Set<string>();
    for (let bindingIndex = 0; bindingIndex < bindingCount; bindingIndex += 1) {
      const binding = ownValue(bindings, String(bindingIndex));
      const operation = ownValue(binding, "operation");
      const contractId = ownValue(binding, "id");
      const contractRevision = ownValue(binding, "revision");
      const validate = ownValue(binding, "validate");
      if (!validOperation(operation) || !validId(contractId, true) || !validRevision(contractRevision) ||
          typeof validate !== "function") throw new Error("invalid operation contract");
      const key = operation + ":" + contractId + ":" + contractRevision;
      if (identities.has(key)) throw new Error("duplicate operation contract");
      identities.add(key);
      // Trusted validators still have their actual boolean result checked below.
      contracts.push(Object.freeze({ operation, id: contractId, revision: contractRevision,
        validate: validate as OperationContract<Payload>["validate"] }));
    }
    const revisions = captured.get(id) ?? new Map<number, OwnerExtensionPoint<Payload>>();
    revisions.set(revision, Object.freeze({ id, revision, contracts: Object.freeze(contracts) }));
    captured.set(id, revisions);
  }
  return captured;
}

function contractReference(value: MetadataValue | undefined): ContractReference {
  if (value === undefined || !metadataRecord(value) || Object.keys(value).sort().join(",") !== "id,revision" ||
      !validId(value.id, true) || !validRevision(value.revision)) throw new Error("invalid contract reference");
  return Object.freeze({ id: value.id, revision: value.revision });
}

function captureContributions(input: unknown): readonly PointContribution<MetadataValue>[] {
  const metadata = snapshotMetadata(input);
  if (!Array.isArray(metadata) || metadata.length === 0 || metadata.length > contributionLimits.contributions) {
    throw new Error("invalid contribution count");
  }
  return metadata.map((value: MetadataValue) => {
    if (!metadataRecord(value) || Object.keys(value).sort().join(",") !==
        "contract,extensionPoint,id,operation,payload,required,schemaVersion") {
      throw new Error("invalid point contribution");
    }
    const { schemaVersion, id, operation, required, payload } = value;
    if (schemaVersion !== 2 || !validId(id) || !validOperation(operation) ||
        typeof required !== "boolean" || payload === undefined) throw new Error("invalid point contribution");
    return Object.freeze({ schemaVersion, id, extensionPoint: contractReference(value.extensionPoint),
      contract: contractReference(value.contract), operation, required, payload });
  });
}

function omit(entry: PointContribution, reason: OmittedPointContribution["reason"]): OmittedPointContribution {
  return Object.freeze({ id: entry.id, extensionPoint: entry.extensionPoint, contract: entry.contract,
    operation: entry.operation, reason });
}

/**
 * Decide a complete v2 metadata batch before exposing any selected contribution.
 * Reuses the existing decoded-JSON snapshot and budgets without a wrapper or a
 * second walk. Bound encoded bytes in the receiving decoder before this call;
 * never supply objects constructed by untrusted candidate JavaScript.
 *
 * Exact point, operation and payload-contract compatibility is checked for the
 * whole batch before trusted synchronous payload predicates run. Compatibility
 * neither executes the four operations nor selects providers, orders wrappers,
 * creates subscriptions, grants authority or owns runtime lifetime.
 */
export function matchPointContributions<const Points extends readonly OwnerExtensionPoint<unknown>[]>(
  input: unknown,
  points: Points,
): PointCompatibilityResultFor<Points>;
export function matchPointContributions<Payload>(
  input: unknown,
  points: readonly OwnerExtensionPoint<Payload>[],
): PointCompatibilityResult<Payload>;
export function matchPointContributions(
  input: unknown,
  points: readonly OwnerExtensionPoint<unknown>[],
): PointCompatibilityResult<unknown> {
  let owners: PointRevisions<unknown>;
  try { owners = capturePoints(points); }
  catch { return refusal("invalid-owner-points"); }
  let entries: readonly PointContribution<MetadataValue>[];
  try { entries = captureContributions(input); }
  catch { return refusal("invalid-contribution-carrier"); }
  if (new Set(entries.map(entry => entry.id)).size !== entries.length) {
    return refusal("duplicate-contribution-identity");
  }

  const bound: { readonly entry: PointContribution<MetadataValue>; readonly contract: OperationContract<unknown> }[] = [];
  const omitted: OmittedPointContribution[] = [];
  for (const entry of entries) {
    const revisions = owners.get(entry.extensionPoint.id);
    const point = revisions?.get(entry.extensionPoint.revision);
    if (!point) {
      if (entry.required) return entryRefusal(revisions ? "unsupported-required-point-revision" : "unknown-required-point", entry);
      omitted.push(omit(entry, revisions ? "unsupported-point-revision" : "unknown-point"));
      continue;
    }
    const contracts = point.contracts.filter(binding => binding.operation === entry.operation);
    if (contracts.length === 0) return entryRefusal("unsupported-point-operation", entry);
    const knownContract = contracts.some(binding => binding.id === entry.contract.id);
    if (!knownContract && point.contracts.some(binding => binding.id === entry.contract.id)) {
      return entryRefusal("unsupported-operation-contract", entry);
    }
    const contract = contracts.find(binding => binding.id === entry.contract.id && binding.revision === entry.contract.revision);
    if (!contract) {
      if (entry.required) return entryRefusal(knownContract ? "unsupported-required-revision" : "unknown-required-contract", entry);
      omitted.push(omit(entry, knownContract ? "unsupported-revision" : "unknown-contract"));
      continue;
    }
    bound.push({ entry, contract });
  }

  const selected: PointContribution<unknown>[] = [];
  for (const { entry, contract } of bound) {
    const payload: unknown = entry.payload;
    try {
      const { validate } = contract;
      const accepted = validate(payload);
      if (accepted !== true) return entryRefusal(accepted === false ? "invalid-contribution-payload" : "invalid-owner-validator", entry);
      selected.push(Object.freeze({ ...entry, payload }));
    } catch { return entryRefusal("invalid-owner-validator", entry); }
  }
  return Object.freeze({ ok: true, selected: Object.freeze(selected), omitted: Object.freeze(omitted) });
}

/** Project already admitted rows onto one exact binding. This performs no admission or validation. */
export function contributionsForBinding<Entry extends PointContribution, const Point extends ContractReference,
  const Binding extends ContractReference & { readonly operation: ContributionOperation }>(
  selected: readonly Entry[], point: Point, binding: Binding,
): readonly ContributionAtBinding<Entry, Point, Binding>[] {
  const { id: pointId, revision: pointRevision } = point;
  const { id: contractId, revision: contractRevision, operation } = binding;
  return Object.freeze(selected.filter((entry): entry is ContributionAtBinding<Entry, Point, Binding> =>
    entry.extensionPoint.id === pointId && entry.extensionPoint.revision === pointRevision &&
    entry.operation === operation && entry.contract.id === contractId && entry.contract.revision === contractRevision));
}
