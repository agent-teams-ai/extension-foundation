import { Effect, RcMap, Result } from "effect"
import type { ManifestState } from "@extension-foundation/core"
import { keyParts, prefixRange, recordKey, stateRecordKey } from "../../domain/record-key.ts"
import { parseState } from "../../domain/records.ts"
import { ownsObject, renamedAddress } from "../../domain/state-address.ts"
import type { StorageFailure } from "../ports/failures.ts"
import type { ObjectId, StateValue } from "../ports/installation.ts"
import { listRecords, readRecord, saveRecord } from "../records/access.ts"
import { changeCell } from "../records/cells.ts"
import type { Cell, Publish } from "../records/cells.ts"
import { declaredState, initialValue } from "../records/state-lookup.ts"
import type { States } from "../records/state-lookup.ts"
import { removeOne, removeStored } from "../records/remove-state.ts"

interface Move {
  readonly from: string
  readonly to: string
  readonly declared: ManifestState
}
interface Side {
  readonly cell: Cell
  readonly publish: Publish
}

const copySession = (states: States, move: Move, target: Side): void => {
  const value = states.memory.session.get(move.from)
  if (value !== undefined && !states.memory.session.has(move.to)) {
    states.memory.session.set(move.to, value)
    target.publish(value, move.declared.initial)
  }
}

// A record that the new key already has stays, so a repeated report finishes what a killed process left.
const copyStored = (states: States, move: Move, target: Side) =>
  Effect.gen(function* () {
    const stored = yield* readRecord(states.records, "state", move.from)
    if (stored === undefined) {
      return
    }
    const parsed = parseState(stored.value)
    if (parsed === undefined) {
      return yield* states.records.failures.storage(new Error(`corrupt state record ${move.from}`))
    }
    const written = yield* saveRecord(states.records, {
      kind: "state",
      key: move.to,
      value: stored.value,
      expected: "absent",
    })
    if (written.saved) {
      const value: StateValue = Object.freeze({ revision: written.revision, ...parsed })
      target.publish(value, move.declared.initial)
    }
  })

const transfer = (states: States, move: Move, source: Side, target: Side) =>
  Effect.gen(function* () {
    if (move.declared.keep === "session") {
      copySession(states, move, target)
    } else {
      yield* copyStored(states, move, target)
      yield* removeStored(states, move.from)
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
    const [, plugin = "", state = "", owner = "", item = ""] = keyParts(key)
    if (!owner.startsWith(".") || !ownsObject(owner.slice(1), from)) {
      return
    }
    // Only a record of an object state names an object. One that the manifest no longer describes so goes too:
    // kept, it would be inherited by the next object of this ID once the state is an object state again.
    const found = yield* declaredState(states, { area, plugin }, state)
    const declared = found?.for === "object" && found.object?.type === from.type ? found : undefined
    const address =
      to === undefined || declared?.object === undefined
        ? undefined
        : renamedAddress({ type: from.type, id: declared.object.id }, item.slice(1), to)
    if (declared === undefined || address === undefined) {
      return yield* removeOne(states, key)
    }
    const next = stateRecordKey({ area, plugin }, state, address)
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
    const moved = yield* Effect.forEach(keys, (key) => Effect.result(apply(states, { area, ...change }, key)))
    const failed = moved.find(Result.isFailure)
    if (failed !== undefined) {
      return yield* Effect.fail(failed.failure)
    }
  })
}
