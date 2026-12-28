import type { RecoveryClaims } from "../ports/recovery.ts"
import type { RetentionDebt } from "../ports/retention.ts"
import { changesOf } from "./changes.ts"
import { createReviews } from "./reviews.ts"
import { Semaphore } from "effect"
import type { Because } from "../../domain/select-active.ts"
import type { ActivePlugin } from "../ports/runtime.ts"
import type { Flow, Problem } from "../ports/permissions.ts"
import type { Choices, Installation } from "../ports/records.ts"

export type RunningSelection = Pick<Installation, "digest" | "installationId" | "generationId" | "headRevision">
export const runningSelection = (value: Installation): RunningSelection => Object.freeze({ digest: value.digest,
  installationId: value.installationId, generationId: value.generationId, headRevision: value.headRevision })
export const sameRunningSelection = (left: RunningSelection, right: RunningSelection): boolean =>
  left.digest === right.digest && left.installationId === right.installationId &&
  left.generationId === right.generationId && left.headRevision === right.headRevision

/** What the Host knows about one area between two commands. The stored records stay the truth. */
export interface AreaState {
  readonly changes: ReturnType<typeof changesOf>
  readonly reviews: ReturnType<typeof createReviews>
  readonly recovery: RecoveryClaims
  cleanupDebts: readonly RetentionDebt[]
  readonly area: string
  /** One change at a time, `settle` included. */
  readonly queue: Semaphore.Semaphore
  /** The native selections that run, in start order. Adoption updates this existing entry. */
  readonly running: Map<string, RunningSelection>
  /** Plugins that did not start: not tried again until they are switched off or removed. */
  readonly failed: Map<string, string>
  inactive: ReadonlyMap<string, Because>
  active: readonly ActivePlugin[]
  choices: Choices
  /** Current names of what manifests and plugin code still call by an old one. */
  rename: (id: string) => string
  /** The flows the access module has. */
  flows: ReadonlyMap<string, readonly Flow[]>
  /** What the needs of each active plugin miss, by the current capabilities. */
  problems: ReadonlyMap<string, readonly Problem[]>
}

export const createAreaState = (area: string, newId: () => string): AreaState => ({
  reviews: createReviews(newId),
  cleanupDebts: [],
  recovery: new Map(),
  area,
  changes: changesOf("commands"),
  queue: Semaphore.makeUnsafe(1),
  running: new Map(),
  failed: new Map(),
  inactive: new Map(),
  active: [],
  choices: { revision: 0, picked: {}, order: {} },
  rename: (id) => id,
  flows: new Map(),
  problems: new Map(),
})
