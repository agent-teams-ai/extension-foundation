import type { OperationContract, OwnerExtensionPoint, PointContribution } from "./point-contracts.ts";

/**
 * Build inert author metadata for one exact owner binding. This does not admit
 * data or authorize execution; receiving Hosts still validate the actual bytes.
 * Only author fields are copied, so extra input cannot override coordinates.
 */
export function createPointContribution<
  const Point extends OwnerExtensionPoint<unknown>,
  const Binding extends NoInfer<Point>["contracts"][number],
>(point: Point, binding: Binding, input: {
  readonly id: string;
  readonly required?: boolean;
  readonly payload: NoInfer<Binding extends OperationContract<infer Payload> ? Payload : never>;
}): PointContribution<Binding extends OperationContract<infer Payload> ? Payload : never> & {
  readonly extensionPoint: Readonly<Pick<Point, "id" | "revision">>;
  readonly contract: Readonly<Pick<Binding, "id" | "revision">>;
  readonly operation: Binding["operation"];
} {
  if (!point.contracts.some(candidate => candidate.id === binding.id &&
      candidate.revision === binding.revision && candidate.operation === binding.operation)) {
    throw new Error("contribution.invalid-binding");
  }
  return {
    schemaVersion: 2,
    id: input.id,
    extensionPoint: { id: point.id, revision: point.revision },
    contract: { id: binding.id, revision: binding.revision },
    operation: binding.operation,
    required: input.required ?? true,
    payload: input.payload,
  };
}
