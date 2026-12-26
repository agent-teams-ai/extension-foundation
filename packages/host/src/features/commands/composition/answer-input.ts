import type { Given } from "../application/ports/permissions.ts"
import type { AreaCommands } from "../contracts/commands.ts"
import type { Wider } from "../contracts/host.ts"

// At the untyped edge even a non-enumerable property or an accessor is not a choice.
const closed = (value: unknown, keys: readonly string[]): boolean =>
  typeof value === "object" && value !== null &&
  (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null) &&
  Reflect.ownKeys(value).every((key) => {
    const field = Object.getOwnPropertyDescriptor(value, key)
    return typeof key === "string" && keys.includes(key) && field?.enumerable === true && "value" in field
  })

const selection = (wider: Wider): Wider | undefined => {
  if (!closed(wider, ["object", "everyone"])) {
    return
  }
  const everyone = Object.hasOwn(wider, "everyone")
  if (everyone && wider.everyone !== true) {
    return
  }
  const audience = everyone ? { everyone: true as const } : {}
  if (!Object.hasOwn(wider, "object")) {
    return audience
  }
  const { object } = wider
  if (object === "every") {
    return { ...audience, object }
  }
  if (object === undefined || !closed(object, ["type", "id"]) ||
    !Object.hasOwn(object, "type") || !Object.hasOwn(object, "id")) {
    return
  }
  const { type, id } = object
  if (typeof type !== "string" || !Array.isArray(id) || Object.getPrototypeOf(id) !== Array.prototype ||
    Reflect.ownKeys(id).length !== id.length + 1) {
    return
  }
  const parts: string[] = []
  for (let index = 0; index < id.length; index += 1) {
    const field = Object.getOwnPropertyDescriptor(id, index)
    if (field?.enumerable !== true || typeof field.value !== "string") {
      return
    }
    parts.push(field.value)
  }
  return { ...audience, object: Object.freeze({ type, id: Object.freeze(parts) }) }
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
