import { metadataRecord, snapshotMetadata } from "./inert-metadata.ts";
import { validId, validRevision } from "./identity.ts";
import type { OperationContract, OwnerExtensionPoint, SelectedPointContribution } from "./point-contracts.ts";

/**
 * Build a detached, recursively frozen author snapshot for one exact owner
 * binding. Unknown fields and accessors refuse before payload inspection.
 * Receiving Hosts still admit the actual bytes; construction grants no effects.
 */
export function createPointContribution<
  const Point extends OwnerExtensionPoint<unknown>,
  const Binding extends NoInfer<Point>["contracts"][number],
>(point: Point, binding: Binding, input: {
  readonly id: string;
  readonly required?: boolean;
  readonly payload: NoInfer<Binding extends OperationContract<infer Payload> ? Payload : never>;
}): SelectedPointContribution<Binding extends OperationContract<infer Payload> ? Payload : never> & {
  readonly extensionPoint: Readonly<Pick<Point, "id" | "revision">>;
  readonly contract: Readonly<Pick<Binding, "id" | "revision">>;
  readonly operation: Binding["operation"];
};
export function createPointContribution(point: OwnerExtensionPoint<unknown>, binding: OperationContract<unknown>,
  input: unknown): SelectedPointContribution<unknown> {
  if (!point.contracts.some(candidate => candidate.id === binding.id &&
      candidate.revision === binding.revision && candidate.operation === binding.operation)) {
    throw new Error("contribution.invalid-binding");
  }
  try {
    if (typeof input !== "object" || input === null || Array.isArray(input)) throw new Error("input record");
    const prototype: unknown = Object.getPrototypeOf(input);
    if (prototype !== Object.prototype && prototype !== null) throw new Error("input prototype");
    // Inspect the complete key set before reading any author field, including payload.
    const keys = Reflect.ownKeys(input);
    if (keys.length < 2 || keys.length > 3 || !keys.includes("id") || !keys.includes("payload") ||
        keys.some(key => key !== "id" && key !== "payload" && key !== "required")) throw new Error("input fields");
    const idProperty = Object.getOwnPropertyDescriptor(input, "id");
    const payloadProperty = Object.getOwnPropertyDescriptor(input, "payload");
    const requiredProperty = Object.getOwnPropertyDescriptor(input, "required");
    if (!idProperty?.enumerable || !("value" in idProperty) || !payloadProperty?.enumerable ||
        !("value" in payloadProperty) || requiredProperty !== undefined &&
        (!requiredProperty.enumerable || !("value" in requiredProperty))) throw new Error("input accessor");
    const id: unknown = idProperty.value;
    const payload: unknown = payloadProperty.value;
    const required: unknown = requiredProperty === undefined ? true : requiredProperty.value;
    const extensionPoint = Object.freeze({ id: point.id, revision: point.revision });
    const contract = Object.freeze({ id: binding.id, revision: binding.revision });
    const operation = binding.operation;
    if (!validId(id) || typeof required !== "boolean" || !validId(extensionPoint.id, true) ||
        !validRevision(extensionPoint.revision) || !validId(contract.id, true) || !validRevision(contract.revision) ||
        !["add", "observe", "decorate", "replace"].includes(operation)) throw new Error("input value");
    // Reuse the exact inert copier and charge the complete serialized carrier to
    // its budgets. No author validator or candidate accessor is invoked here.
    const captured = snapshotMetadata([{ schemaVersion: 2, id, extensionPoint, contract, operation, required, payload }]);
    if (typeof captured !== "object" || captured === null || metadataRecord(captured)) throw new Error("input carrier");
    const row = captured[0];
    if (row === undefined || !metadataRecord(row) || row.payload === undefined) throw new Error("input payload");
    if (row.schemaVersion !== 2 || !validId(row.id) || typeof row.required !== "boolean" ||
        row.extensionPoint === undefined || !metadataRecord(row.extensionPoint) || !validId(row.extensionPoint.id, true) || !validRevision(row.extensionPoint.revision) ||
        row.contract === undefined || !metadataRecord(row.contract) || !validId(row.contract.id, true) || !validRevision(row.contract.revision) ||
        (row.operation !== "add" && row.operation !== "observe" && row.operation !== "decorate" && row.operation !== "replace")) throw new Error("input snapshot");
    return Object.freeze({ schemaVersion: row.schemaVersion, id: row.id,
      extensionPoint: Object.freeze({ id: row.extensionPoint.id, revision: row.extensionPoint.revision }),
      contract: Object.freeze({ id: row.contract.id, revision: row.contract.revision }),
      operation: row.operation, required: row.required, payload: row.payload });
  } catch {
    throw new Error("contribution.invalid-input");
  }
}
