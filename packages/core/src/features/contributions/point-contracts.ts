import type { CompatibilityFailure, OwnerContract } from "./contracts.ts";

export type ContributionOperation = "add" | "observe" | "decorate" | "replace";

export interface ContractReference {
  readonly id: string;
  readonly revision: number;
}

/** Inert metadata only. The owner separately binds and authorizes executable code. */
export interface PointContribution<Payload = unknown> {
  readonly schemaVersion: 2;
  readonly id: string;
  readonly extensionPoint: ContractReference;
  readonly contract: ContractReference;
  readonly operation: ContributionOperation;
  readonly required: boolean;
  readonly payload: Payload;
}

/** One explicitly supported exact payload-contract revision for this operation. */
export interface OperationContract<Payload> extends OwnerContract<Payload> {
  readonly operation: ContributionOperation;
}

/**
 * Trusted owner configuration. List each point id/revision once and each
 * operation/contract id/revision once within it. Different exact revisions may
 * coexist; none implies conversion or compatibility with another revision.
 * Separate operation/contract lists would accidentally admit their product.
 */
export interface OwnerExtensionPoint<Payload> extends ContractReference {
  readonly contracts: readonly OperationContract<Payload>[];
}

export interface OmittedPointContribution {
  readonly id: string;
  readonly extensionPoint: ContractReference;
  readonly contract: ContractReference;
  readonly operation: ContributionOperation;
  readonly reason: "unknown-point" | "unsupported-point-revision" | "unknown-contract" | "unsupported-revision";
}

export type PointCompatibilityFailure = Exclude<CompatibilityFailure, "invalid-owner-contracts"> |
  "invalid-owner-points" | "unknown-required-point" | "unsupported-required-point-revision" |
  "unsupported-point-operation" | "unsupported-operation-contract";

export type PointCompatibilityResult<Payload> =
  | {
    readonly ok: true;
    readonly selected: readonly PointContribution<Payload>[];
    readonly omitted: readonly OmittedPointContribution[];
  }
  | { readonly ok: false; readonly reason: PointCompatibilityFailure };
