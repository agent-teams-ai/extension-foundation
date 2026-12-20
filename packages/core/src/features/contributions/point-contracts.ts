import type { OwnerContract, ReadonlyMetadata } from "./contracts.ts";

export type ContributionOperation = "add" | "observe" | "decorate" | "replace";

/** Canonical operation vocabulary shared by inert authoring and release planning. */
export function isContributionOperation(value: unknown): value is ContributionOperation {
  return value === "add" || value === "observe" || value === "decorate" || value === "replace";
}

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

export type PointCompatibilityFailure = "invalid-contribution-carrier" | "duplicate-contribution-identity" |
  "unknown-required-contract" | "unsupported-required-revision" |
  "invalid-contribution-payload" | "invalid-owner-validator" |
  "invalid-owner-points" | "unknown-required-point" | "unsupported-required-point-revision" |
  "unsupported-point-operation" | "unsupported-operation-contract";

export type PointBatchFailure = "invalid-owner-points" | "invalid-contribution-carrier" | "duplicate-contribution-identity";
export type PointEntryFailure = Exclude<PointCompatibilityFailure, PointBatchFailure>;

export type PointCompatibilityRefusal =
  | { readonly ok: false; readonly reason: PointBatchFailure; readonly contribution?: never }
  | { readonly ok: false; readonly reason: PointEntryFailure;
      readonly contribution: Readonly<Pick<PointContribution, "id" | "extensionPoint" | "contract" | "operation">> };

/** The admitted payload is a frozen snapshot, not the author's mutable input. */
export type SelectedPointContribution<Payload> = PointContribution<ReadonlyMetadata<Payload>>;

export type PointCompatibilityResult<Payload> =
  | {
    readonly ok: true;
    readonly selected: readonly SelectedPointContribution<Payload>[];
    readonly omitted: readonly OmittedPointContribution[];
  }
  | PointCompatibilityRefusal;

/** Author input for an exact owner descriptor; payload retains its declared mutability. */
export type PointContributionFor<Point> = Point extends OwnerExtensionPoint<unknown>
  ? Point["contracts"][number] extends infer Binding
    ? Binding extends OperationContract<infer Payload>
      ? PointContribution<Payload> & {
        readonly extensionPoint: Readonly<Pick<Point, "id" | "revision">>;
        readonly contract: Readonly<Pick<Binding, "id" | "revision">>;
        readonly operation: Binding["operation"];
      } : never
    : never
  : never;

/** The admitted row has the same binding relation, with detached readonly metadata. */
export type MatchedPointContribution<Point> = ReadonlyMetadata<PointContributionFor<Point>>;

export type PointCompatibilityResultFor<Points extends readonly OwnerExtensionPoint<unknown>[]> =
  | { readonly ok: true; readonly selected: readonly MatchedPointContribution<Points[number]>[];
      readonly omitted: readonly OmittedPointContribution[] }
  | PointCompatibilityRefusal;

/** Eliminate only provably incompatible rows; widened input never gains a payload type. */
export type ContributionAtBinding<Entry extends PointContribution, Point extends ContractReference,
  Binding extends ContractReference & { readonly operation: ContributionOperation }> = Entry extends PointContribution
  ? [Entry["extensionPoint"]["id"] & Point["id"]] extends [never] ? never
    : [Entry["extensionPoint"]["revision"] & Point["revision"]] extends [never] ? never
    : [Entry["contract"]["id"] & Binding["id"]] extends [never] ? never
    : [Entry["contract"]["revision"] & Binding["revision"]] extends [never] ? never
    : [Entry["operation"] & Binding["operation"]] extends [never] ? never
    : Entry
  : never;
