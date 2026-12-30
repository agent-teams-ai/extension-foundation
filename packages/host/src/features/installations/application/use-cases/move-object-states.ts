import { objectStateDeclaration } from "../records/object-state-declaration.ts"
import { Effect, RcMap, Result } from "effect"
import { jsonCopy } from "../../domain/json.ts"
import { canonicalJson } from "@extension-foundation/core"
import type { ManifestState } from "@extension-foundation/core"
import { keyParts, prefixRange, recordKey, stateRecordKey } from "../../domain/record-key.ts"
import { parseState } from "../../domain/records.ts"
import { ownsObject, renamedAddress } from "../../domain/state-address.ts"
import type { StorageFailure } from "../ports/failures.ts"
import type { ObjectId } from "../ports/installation.ts"
import { listRecords, readRecord, removeRecord, saveRecord } from "../records/access.ts"
import { changeCell } from "../records/cells.ts"
import type { Cell, Publish } from "../records/cells.ts"
import { initialValue } from "../records/state-lookup.ts"
import type { States } from "../records/state-lookup.ts"
import { removeOne } from "../records/remove-state.ts"

interface Move {
  readonly from: string
  readonly to: string
  readonly declared: ManifestState
}
interface Side {
  readonly cell: Cell
  readonly publish: Publish
}

const collision = (states: States, key: string) => states.records.failures.storage({ code: "object-collision", key })

const copySession = (states: States, move: Move, target: Side) => Effect.gen(function* () {
  const value = states.memory.session.get(move.from)
  if (value === undefined) {return}
  if (states.memory.session.has(move.to)) {return yield* collision(states, move.to)}
  states.memory.session.set(move.to, value)
  target.publish(value, move.declared.initial)
})

// A retry may finish only its own proven copy, never another object's coincidentally equal value.
const copyStored = (states: States, move: Move, target: Side) => Effect.gen(function* () {
  const stored = yield* readRecord(states.records, "state", move.from)
  if (stored === undefined) {return}
  const parsed = parseState(stored.value)
  if (parsed === undefined) {return yield* states.records.failures.storage(new Error(`corrupt state record ${move.from}`))}
  const copied = { ...parsed, movedFrom: { key: move.from, revision: stored.revision } }
  const written = yield* saveRecord(states.records, { kind: "state", key: move.to, value: jsonCopy(copied), expected: "absent" })
  if (!written.saved) {
    const found = yield* readRecord(states.records, "state", move.to)
    if (found === undefined || canonicalJson(found.value) !== canonicalJson(copied)) {return yield* collision(states, move.to)}
  } else {
    target.publish(Object.freeze({ revision: written.revision, value: parsed.value, activity: parsed.activity }), move.declared.initial)
  }
  if (!(yield* removeRecord(states.records, "state", stored))) {
    return yield* states.records.failures.storage({ code: "object-source-changed", key: move.from })
  }
})

const transfer = (states: States, move: Move, source: Side, target: Side) =>
  Effect.gen(function* () {
    if (move.declared.keep === "session") {
      yield* copySession(states, move, target)
    } else {
      yield* copyStored(states, move, target)
    }
    states.memory.session.delete(move.from)
    if (source.cell.current !== undefined) {
      source.publish(initialValue(move.declared.initial), move.declared.initial)
    }
  })

// Both keys are held, taken in the order of their text so that two opposite renames cannot wait for each other.
const moveOne = (states: States, move: Move) =>
  Effect.scoped(
    Effect.gen(function* () {
      const source = yield* RcMap.get(states.memory.cells, move.from)
      const target = yield* RcMap.get(states.memory.cells, move.to)
      const sourceFirst = move.from < move.to
      const [first, second] = sourceFirst ? [source, target] : [target, source]
      yield* changeCell(first, (publishFirst) =>
        changeCell(second, (publishSecond) =>
          transfer(
            states,
            move,
            { cell: source, publish: sourceFirst ? publishFirst : publishSecond },
            { cell: target, publish: sourceFirst ? publishSecond : publishFirst },
          ),
        ),
      )
    }),
  )

interface Report {
  readonly area: string
  readonly from: ObjectId
  readonly to: ObjectId | undefined
}

// Without an installed manifest the fields of the key are unknown: the record goes rather than being inherited.
const apply = (states: States, report: Report, key: string) =>
  Effect.gen(function* () {
    const { area, from, to } = report
    const [, plugin = "", set = "", state = "", owner = "", item = ""] = keyParts(key)
    if (!owner.startsWith(".") || !ownsObject(owner.slice(1), from)) {
      return
    }
    // Only a record of an object state names an object. One that the manifest no longer describes so goes too:
    // kept, it would be inherited by the next object of this ID once the state is an object state again.
    const declared = yield* objectStateDeclaration(states, { area, plugin, set, state, from })
    const address =
      to === undefined || declared?.object === undefined
        ? undefined
        : renamedAddress({ type: from.type, id: declared.object.id }, item.slice(1), to)
    if (declared === undefined || address === undefined) {
      return yield* removeOne(states, key)
    }
    const next = stateRecordKey({ area, plugin }, set, state, address)
    if (next !== key) {
      yield* moveOne(states, { from: key, to: next, declared })
    }
  })

export function moveObjectStates(
  states: States,
  area: string,
  change: { readonly from: ObjectId; readonly to: ObjectId | undefined },
): Effect.Effect<void, StorageFailure> {
  const prefix = recordKey(area)
  return Effect.gen(function* () {
    const stored = yield* listRecords(states.records, "state", prefixRange(prefix))
    const inMemory = [...states.memory.session.keys()].filter((key) => key.startsWith(prefix))
    const keys = new Set([...stored.map((record) => record.key), ...inMemory])
    // One record that cannot be moved, as of a plugin with a broken manifest, does not stop the rest. The report
    // still fails, so that the application repeats it.
    const owners = yield* listRecords(states.records, "installation", prefixRange(prefix))
    const archives = yield* listRecords(states.records, "archive", prefixRange(prefix))
    const plugins = new Set([...keys, ...owners.map(one => one.key), ...archives.map(one => one.key)].map(key => keyParts(key).at(1)).filter(plugin => plugin !== undefined))
    const moved = yield* Effect.forEach(plugins, plugin => Effect.result(states.custody.change({ area, plugin },
      Effect.gen(function* () {
        const ownerPrefix = recordKey(area, plugin)
        const fresh = yield* listRecords(states.records, "state", prefixRange(ownerPrefix))
        const sessions = [...states.memory.session.keys()].filter(key => key.startsWith(ownerPrefix))
        const currentKeys = new Set([...fresh.map(one => one.key), ...sessions])
        yield* Effect.forEach(currentKeys, key => apply(states, { area, ...change }, key), { discard: true })
      }),
    )))
    const failed = moved.find(Result.isFailure)
    if (failed !== undefined) {
      return yield* Effect.fail(failed.failure)
    }
  })
}
