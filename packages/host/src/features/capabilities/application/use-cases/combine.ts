import { CallError } from "@extension-foundation/core"
import type { Entry, Owner } from "../ports/capabilities.ts"

const NOTIFY = "host/notify"
const effects = ["read", "change", "send", "run"] as const

const important = ({ importance }: Entry): boolean => importance !== "ordinary"

/** Why `group` may not stand for `part`: its own fields must never promise less than a part does. */
function wrongPart(group: Entry, part: Entry | undefined): string | undefined {
  if (part === undefined) {
    return "is not in the list"
  }
  if (part.parts !== undefined) {
    return "is a group itself"
  }
  if (effects.indexOf(part.effect) > effects.indexOf(group.effect)) {
    return "has a higher effect"
  }
  if (important(part) && !important(group)) {
    return "has a higher importance"
  }
  if (part.object !== undefined && group.object?.type !== part.object.type) {
    return "has an object that the group does not have"
  }
  if (part.only?.required === true && group.only?.required !== true) {
    return "requires a limit that the group does not require"
  }
  return undefined
}

function checkGroups(entries: ReadonlyMap<string, Entry>): void {
  for (const group of entries.values()) {
    for (const id of group.parts ?? []) {
      const wrong = wrongPart(group, entries.get(id))
      if (wrong !== undefined) {
        throw new TypeError(`capability group "${group.id}": the part "${id}" ${wrong}`)
      }
    }
  }
}

/** What the definition of the platform says about its notification. */
type Notify = Pick<Entry, "contract" | "effect">

// An application must not describe the platform, and cannot call its notification harmless.
function checkedApplicationEntry<Info extends Entry>(entry: Info, notify: Notify): Info {
  const { id, contract, importance } = entry
  if (id !== NOTIFY) {
    if (id.startsWith("host/")) {
      throw new TypeError(`capability "${id}": "host/" belongs to the platform`)
    }
    return entry
  }
  if (contract !== notify.contract) {
    throw new TypeError(`capability "${id}" must have the contract of the platform definition`)
  }
  if (importance === "ordinary") {
    throw new TypeError(`capability "${id}" cannot be of ordinary importance`)
  }
  return { ...entry, effect: notify.effect }
}

/** One list from the application and the platform; a call goes to the owner of its ID. */
export function combineCapabilities<Info extends Entry, Origin>(
  application: Owner<Info, Origin>,
  platform: Owner<Info, Origin>,
  notify: Notify,
): Owner<Info, Origin> {
  const owners = new Map<string, Owner<Info, Origin>>()
  const entries = new Map<string, Info>()
  const own = application.list().map((entry) => checkedApplicationEntry(entry, notify))
  for (const [owner, list] of [[application, own], [platform, platform.list()]] as const) {
    for (const entry of list) {
      if (entries.has(entry.id)) {
        throw new TypeError(`capability "${entry.id}" is listed twice`)
      }
      entries.set(entry.id, entry)
      owners.set(entry.id, owner)
    }
  }
  checkGroups(entries)
  const list = Object.freeze([...entries.values()])
  return Object.freeze({
    list: () => list,
    run: async (id, input, origin) => {
      const owner = owners.get(id)
      if (owner === undefined) {
        throw new CallError("unavailable", "never")
      }
      return owner.run(id, input, origin)
    },
  } satisfies Owner<Info, Origin>)
}
