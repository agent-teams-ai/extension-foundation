import { canonicalJson } from "@extension-foundation/core"
import { jsonCopy } from "../domain/json.ts"
import type { PluginStorage } from "../contracts/storage.ts"

export interface StorageCheck {
  readonly name: string
  readonly run: () => Promise<void>
}

// A storage may give back an object with its keys in another order.
const comparable = (value: unknown): string => (value === undefined ? "undefined" : canonicalJson(jsonCopy(value)))

const same = (actual: unknown, expected: unknown): void => {
  const [left, right] = [comparable(actual), comparable(expected)]
  if (left !== right) {
    throw new Error(`storage check: expected ${right}, got ${left}`)
  }
}

const add = (storage: PluginStorage, key: string, value = key) =>
  storage.save({ kind: "state", key, value, expected: "absent" })
const keys = async (storage: PluginStorage, from: string, to: string) =>
  (await storage.list("state", { from, to })).map((record) => record.key)

const absentTwice = async (storage: PluginStorage) => {
  same((await add(storage, "a/")).saved, true)
  same((await add(storage, "a/", "other")).saved, false)
  same((await storage.read("state", "a/"))?.value, "a/")
}

const oneRevisionTwoWriters = async (storage: PluginStorage) => {
  const created = await add(storage, "a/")
  if (!created.saved) {
    throw new Error("storage check: a new record was not saved")
  }
  const write = (value: string) => storage.save({ kind: "state", key: "a/", value, expected: created.revision })
  const [first, second] = await Promise.all([write("first"), write("second")])
  same(
    [first.saved, second.saved].toSorted((left, right) => Number(left) - Number(right)),
    [false, true],
  )
  same((await storage.read("state", "a/"))?.value, first.saved ? "first" : "second")
}

const removeExpectsRevision = async (storage: PluginStorage) => {
  const created = await add(storage, "a/")
  if (!created.saved) {
    throw new Error("storage check: a new record was not saved")
  }
  same(await storage.remove("state", "a/", created.revision + 1), false)
  same(await storage.remove("state", "a/", created.revision), true)
  same(await storage.read("state", "a/"), undefined)
  same(await storage.remove("state", "a/", created.revision), false)
}

const byteOrderAndRange = async (storage: PluginStorage) => {
  for (const key of ["b/", "aB/", "a/", "a%2F/", "a-b/"]) {
    await add(storage, key)
  }
  same(await keys(storage, "a", "b"), ["a%2F/", "a-b/", "a/", "aB/"])
  same(await keys(storage, "a/", "a0"), ["a/"])
}

const kindsAndValues = async (storage: PluginStorage) => {
  const value = { text: "\u00e9\u20ac", list: [1, null, true], nested: { empty: {} } }
  await storage.save({ kind: "manifest", key: "a/", value, expected: "absent" })
  same((await storage.read("manifest", "a/"))?.value, value)
  same(await storage.read("state", "a/"), undefined)
  same(await keys(storage, "a", "b"), [])
}

const oneRevisionEverywhere = async (storage: PluginStorage) => {
  let expected: number | "absent" = "absent"
  for (const value of ["first", "second"]) {
    const written = await storage.save({ kind: "state", key: "a/", value, expected })
    if (!written.saved) {
      throw new Error("storage check: the record was not saved")
    }
    expected = written.revision
    same((await storage.read("state", "a/"))?.revision, written.revision)
    const listed = await storage.list("state", { from: "a/", to: "a0" })
    same(
      listed.map((record) => record.revision),
      [written.revision],
    )
  }
}

const missingRecordHasNoRevision = async (storage: PluginStorage) => {
  same((await storage.save({ kind: "state", key: "a/", value: null, expected: 1 })).saved, false)
  same(await storage.read("state", "a/"), undefined)
}

const revisionsSurviveRecreation = async (storage: PluginStorage) => {
  const first = await add(storage, "a/")
  if (!first.saved) {throw new Error("storage check: missing first save")}
  same(await storage.remove("state", "a/", first.revision), true)
  const next = await add(storage, "a/", "new lifetime")
  if (!next.saved) {throw new Error("storage check: missing replacement")}
  same(next.revision > first.revision, true)
  same((await storage.save({ kind: "state", key: "a/", value: "stale", expected: first.revision })).saved, false)
  same(await storage.remove("state", "a/", first.revision), false)
  same((await storage.read("state", "a/"))?.value, "new lifetime")
}

const conditionalSlot = async (storage: PluginStorage) => {
  const slots = storage.installationSlots
  const owner = await slots.claim()
  try {
    const absent = await slots.observe("a/", owner, { vacant: true })
    const first = await slots.compare({ key: "a/", owner, condition: absent.condition, value: { lifetime: "first" } })
    if (!first.saved) {throw new Error("storage check: missing conditional save")}
    const vacant = await slots.compare({ key: "a/", owner, condition: first.condition, value: { vacant: true } })
    if (!vacant.saved) {throw new Error("storage check: missing conditional vacancy")}
    same((await slots.compare({ key: "a/", owner, condition: absent.condition, value: { lifetime: "delayed create" } })).saved, false)
    same((await slots.compare({ key: "a/", owner, condition: first.condition, value: { lifetime: "delayed update" } })).saved, false)
    const fresh = await slots.compare({ key: "a/", owner, condition: vacant.condition, value: { lifetime: "second" } })
    same(fresh.saved, true)
    same((await slots.observe("a/", owner, null)).value, { lifetime: "second" })
  } finally {
    await slots.release(owner)
  }
}

const lostSlotReply = async (storage: PluginStorage) => {
  const slots = storage.installationSlots
  const owner = await slots.claim()
  try {
    const at = await slots.observe("a/", owner, { vacant: true })
    try {
      const lostReply = async () => {
        await slots.compare({ key: "a/", owner, condition: at.condition, value: { selected: "B", receipt: "T" } })
        throw new Error("lost reply")
      }
      await lostReply()
    } catch (error) {
      if (!(error instanceof Error) || error.message !== "lost reply") {throw error}
    }
    same((await slots.observe("a/", owner, null)).value, { selected: "B", receipt: "T" })
    same((await slots.compare({ key: "a/", owner, condition: at.condition, value: { selected: "A" } })).saved, false)
  } finally {
    await slots.release(owner)
  }
}

/** What every `PluginStorage` must do; each check gets an empty one. Run them with any test runner. */
export function storageChecks(
  create: () => Promise<{ storage: PluginStorage; dispose: () => Promise<void> }>,
): readonly StorageCheck[] {
  const checks = Object.entries({
    "a second save of an absent record is refused": absentTwice,
    "of two writers with one revision one is saved": oneRevisionTwoWriters,
    "remove expects the revision": removeExpectsRevision,
    "a range lists keys in byte order": byteOrderAndRange,
    "kinds are separate and values are kept": kindsAndValues,
    "save, read and list report one revision": oneRevisionEverywhere,
    "a numeric revision is refused for a missing record": missingRecordHasNoRevision,
    "stale numeric save and delete cannot change a recreated record": revisionsSurviveRecreation,
    "conditional slots retain vacancy and refuse old absence or write conditions": conditionalSlot,
    "a lost publication reply is recovered from the exact durable slot": lostSlotReply,
  })
  return checks.map(([name, check]) => ({
    name,
    run: async () => {
      const { storage, dispose } = await create()
      try {
        await check(storage)
      } finally {
        await dispose()
      }
    },
  }))
}
