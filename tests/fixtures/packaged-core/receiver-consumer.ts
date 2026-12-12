import { matchContributions, matchPointContributions, type OwnerContract } from "@extension-foundation/core";

interface Capacity { readonly slots: number }
const capacity = (value: unknown): value is Capacity =>
  typeof value === "object" && value !== null && Object.keys(value).length === 1 &&
  "slots" in value && typeof value.slots === "number" && Number.isSafeInteger(value.slots) && value.slots >= 0;

class CapacityOwner {
  calls = 0;
  constructor(readonly maximum: number) {}
  validate(value: unknown): value is Capacity {
    this.calls += 1;
    return capacity(value) && value.slots <= this.maximum;
  }
}

/** Ordinary consumers choose their callable's state; EF supplies no implicit receiver. */
export function observe() {
  const receivers: boolean[] = [];
  const ordinary: OwnerContract<Capacity>["validate"] = function(this: void, value): value is Capacity {
    receivers.push(this === undefined);
    return capacity(value) && value.slots <= 8;
  };
  const maximum = 6;
  const closure: OwnerContract<Capacity>["validate"] = (value): value is Capacity =>
    capacity(value) && value.slots <= maximum;
  const boundOwner = new CapacityOwner(4);
  const bound: OwnerContract<Capacity>["validate"] = boundOwner.validate.bind(boundOwner);
  const cases = [
    { validate: ordinary, accepted: 7, rejected: 9 },
    { validate: closure, accepted: 5, rejected: 7 },
    { validate: bound, accepted: 4, rejected: 5 },
  ];
  const v1: number[] = [];
  const v2: number[] = [];
  const refusals: string[] = [];
  for (const item of cases) {
    const contract = { id: "scheduler/capacity", revision: 1, validate: item.validate };
    const legacy = { id: "queue/capacity", contract: contract.id, revision: 1, required: true,
      payload: { slots: item.accepted } };
    const point = { id: "scheduler/admission", revision: 1,
      contracts: [{ ...contract, operation: "add" as const }] };
    const modern = { schemaVersion: 2 as const, id: legacy.id,
      extensionPoint: { id: point.id, revision: point.revision },
      contract: { id: contract.id, revision: contract.revision }, operation: "add" as const,
      required: true, payload: legacy.payload };
    const oldResult = matchContributions([legacy], [contract]);
    const pointResult = matchPointContributions([modern], [point]);
    if (!oldResult.ok || !pointResult.ok) throw new Error("Installed owner callable must accept its declared capacity");
    v1.push(oldResult.selected[0]!.payload.slots - 3);
    v2.push(pointResult.selected[0]!.payload.slots - 3);
    for (const refused of [
      matchContributions([{ ...legacy, payload: { slots: item.rejected } }], [contract]),
      matchPointContributions([{ ...modern, payload: { slots: item.rejected } }], [point]),
    ]) {
      if (refused.ok) throw new Error("Installed owner callable must enforce its own capacity");
      refusals.push(refused.reason);
    }
  }
  return { v1, v2, receivers, refusals, boundCalls: boundOwner.calls };
}
