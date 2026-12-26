import { Semaphore } from "effect"
import type { Because } from "../../domain/select-active.ts"
import type { ActivePlugin } from "../ports/runtime.ts"
import type { Flow, Problem } from "../ports/permissions.ts"
import type { Choices } from "../ports/records.ts"

/** What the Host knows about one area between two commands. The stored records stay the truth. */
export interface AreaState {
  readonly area: string
  /** One change at a time, `settle` included. */
  readonly queue: Semaphore.Semaphore
  /** The plugins that run, in start order, with the digest they were started from. */
  readonly running: Map<string, string>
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

export const createAreaState = (area: string): AreaState => ({
  area,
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
