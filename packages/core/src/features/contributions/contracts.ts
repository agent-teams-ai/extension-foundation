/** The owner supplies a trusted synchronous predicate, called without a receiver. */
export interface OwnerContract<Payload> {
  readonly id: string;
  readonly revision: number;
  readonly validate: (this: void, payload: unknown) => payload is Payload;
}

/** Match the recursively frozen JSON snapshot without changing the author's input type. */
export type ReadonlyMetadata<Payload> = Payload extends string | number | boolean | null ? Payload
  : Payload extends object ? { readonly [Key in keyof Payload]: ReadonlyMetadata<Payload[Key]> } : Payload;

/** Bounds apply to the entire decoded contribution list, including envelope keys. */
export const contributionLimits = Object.freeze({
  contributions: 64,
  ownerContracts: 64,
  nodes: 2_048,
  depth: 16,
  textUnits: 65_536,
  identityUnits: 128,
});
