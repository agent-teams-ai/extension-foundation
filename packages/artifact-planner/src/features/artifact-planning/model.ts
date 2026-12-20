import type { ContributionOperation } from "@extension-foundation/core";

/** Private finite snapshot model; authenticated metadata is supplied by the existing Host owner. */
export interface Requirement { readonly id: string; readonly range: string }
export interface Capability { readonly id: string; readonly version: string }
export interface PointOffer { readonly point: string; readonly revision: number; readonly operations: readonly ContributionOperation[];
  readonly dataContract: string; readonly dataRevision: number }
export interface PointRequirement { readonly contributionId: string; readonly owner: { readonly kind: "host" } | { readonly kind: "plugin"; readonly publisher: string; readonly id: string };
  readonly point: string; readonly revision: number; readonly operation: ContributionOperation; readonly dataContract: string;
  readonly dataRevision: number; readonly optional: boolean }
export type PointBinding = {
  readonly consumer: LockEntry; readonly requirement: PointRequirement;
  readonly provider?: LockEntry; readonly hostRevision?: string;
} & ({ readonly status: "bound"; readonly reason?: never }
  | { readonly status: "absent"; readonly reason: "owner-absent" | "point-absent" | "binding-absent" });
export interface Release {
  readonly publisher: string;
  readonly id: string;
  readonly version: string;
  readonly target: string;
  readonly digest: string;
  readonly requires: readonly Requirement[];
  readonly host: readonly Requirement[];
  readonly peers: readonly Requirement[];
  readonly optional: readonly Requirement[];
  readonly provides: readonly Capability[];
  readonly pointOffers: readonly PointOffer[];
  readonly pointRequirements: readonly PointRequirement[];
  readonly permissions: readonly string[];
}
export interface LockEntry { readonly publisher: string; readonly id: string; readonly version: string; readonly target: string; readonly digest: string }
export interface PriorLock { readonly policy: string; readonly target: string; readonly scope: string; readonly entries: readonly LockEntry[];
  readonly peerBindings?: Readonly<Record<string, readonly string[]>>; readonly pointBindings: readonly PointBinding[] }
export interface PlannerInput {
  readonly policy: string;
  readonly snapshot: string;
  readonly window: string;
  readonly complete: boolean;
  readonly plugins: readonly string[];
  readonly releases: readonly Release[];
  /** Exact captured inert manifest JSON, after verification by its separate owner. */
  readonly manifests: Readonly<Record<string, string>>;
  readonly scope: string;
  readonly target: string;
  readonly expectedRevision: string;
  readonly hostRevision: string;
  readonly roots: readonly Requirement[];
  readonly bundles: readonly { readonly id: string; readonly roots: readonly Requirement[] }[];
  readonly capabilities: readonly Capability[];
  /** Explicit peer routes also select optional providers; an unavailable route never falls back to Host. */
  readonly peerBindings: Readonly<Record<string, readonly string[]>>;
  /** Distinct exact id/revision/dataContract/dataRevision tuples may coexist; operations belong only to their listed tuple. */
  readonly points: readonly { readonly id: string; readonly revision: number; readonly operations: readonly ContributionOperation[]; readonly dataContract: string; readonly dataRevision: number }[];
  readonly denied: readonly string[];
  readonly prior?: PriorLock;
  readonly changes: { readonly add: readonly string[]; readonly remove: readonly string[]; readonly replace: readonly string[]; readonly rebind?: readonly string[] };
  readonly limits: { readonly bytes: number; readonly candidates: number; readonly packages: number; readonly edges: number;
    readonly depth: number; readonly turns: number; readonly diagnostics: number };
}
export interface OptionalBinding { readonly owner: string; readonly capability: string;
  readonly provider?: { readonly kind: "host" } | { readonly kind: "plugin"; readonly id: string };
  readonly status: "bound" | "absent" | "incompatible" | "denied" }
export type PlanResult =
  | { readonly status: "planned"; readonly canonical: string; readonly entries: readonly LockEntry[];
      readonly optional: readonly OptionalBinding[]; readonly pointBindings: readonly PointBinding[]; readonly delta: readonly { readonly id: string; readonly action: "add" | "remove" | "replace" | "rebind" }[];
      readonly turns: number }
  | { readonly status: "refused"; readonly reason: string; readonly details: readonly string[]; readonly turns: number };
