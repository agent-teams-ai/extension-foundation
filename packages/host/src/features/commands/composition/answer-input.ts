import { snapshotMetadata } from "@extension-foundation/core"
import type { MetadataRecord, MetadataValue } from "@extension-foundation/core"
import type { Given } from "../application/ports/permissions.ts"
import type { AreaCommands } from "../contracts/commands.ts"
import type { Wider } from "../contracts/host.ts"

const record = (value: MetadataValue): value is MetadataRecord =>
  typeof value === "object" && value !== null && !Array.isArray(value)

const array = (value: MetadataValue): value is readonly MetadataValue[] => Array.isArray(value)

// The shared snapshot has already refused non-inert properties without reading accessors.
const closed = (value: MetadataRecord, keys: readonly string[]): boolean =>
  Object.keys(value).every((key) => keys.includes(key))

const selection = (wider: Wider): Wider | undefined => {
  const value = snapshotMetadata(wider)
  if (!record(value) || !closed(value, ["object", "everyone"])) {
    return
  }
  const everyone = Object.hasOwn(value, "everyone")
  if (everyone && value.everyone !== true) {
    return
  }
  const audience = everyone ? { everyone: true as const } : {}
  if (!Object.hasOwn(value, "object")) {
    return audience
  }
  const { object } = value
  if (object === "every") {
    return { ...audience, object }
  }
  if (object === undefined || !record(object) || !closed(object, ["type", "id"]) ||
    !Object.hasOwn(object, "type") || !Object.hasOwn(object, "id")) {
    return
  }
  const { type, id } = object
  if (typeof type !== "string" || id === undefined || !array(id) || !id.every((part): part is string => typeof part === "string")) {
    return
  }
  return { ...audience, object: Object.freeze({ type, id }) }
}

/** Snapshot the authenticated actor and the exact question reference before an asynchronous decision. */
export function answerInput(...[question, answer, by, wider]: Parameters<AreaCommands["answer"]>): Given | undefined {
  try {
    const actor = Object.freeze({ kind: by.kind, id: by.id })
    const { id, revision } = question
    if (typeof id !== "string" || !Number.isSafeInteger(revision) || revision <= 0 ||
      !["once", "session", "always", "no", "closed"].includes(answer)) {
      return
    }
    const choice = wider === undefined ? {} : selection(wider)
    if (choice !== undefined) {
      return Object.freeze({ ...choice, id, revision, answer, by: actor })
    }
    return
  } catch {
    // An unreadable record cannot supply an answer.
    return
  }
}
