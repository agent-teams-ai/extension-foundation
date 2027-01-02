import { parseVacant } from "../../domain/selection-record.ts"
import type { Json, Manifest, ManifestState } from "@extension-foundation/core"
import { Effect } from "effect"
import { jsonCopy, parseJson } from "../../domain/json.ts"
import { recordKey, stateRecordKey } from "../../domain/record-key.ts"
import { parseInstallation, parseManifest, parseState } from "../../domain/records.ts"
import { stateAddress } from "../../domain/state-address.ts"
import type { StateCorruptionFailure, StorageFailure, ValueFailure } from "../ports/failures.ts"
import type { Installation, StateRef, StateValue } from "../ports/installation.ts"
import { readRecord } from "./access.ts"
import type { Records } from "./access.ts"
import type { InstallationCustody } from "../ports/custody.ts"
import type { StateMemory } from "./cells.ts"

export interface States {
  readonly custody: InstallationCustody
  readonly records: Records
  readonly memory: StateMemory
}
export interface StateTarget {
  readonly ref: StateRef
  readonly key: string
  readonly declared: ManifestState
  readonly installation: Installation
}

const corrupt = (states: States, ref: StateRef): ValueFailure =>
  states.records.failures.value(ref.state, ["corrupt record"])
const unknown = (states: States, ref: StateRef): ValueFailure =>
  states.records.failures.value(ref.state, ["unknown state"])

const manifestOf = (states: States, ref: StateRef): Effect.Effect<{ readonly manifest: Manifest; readonly installation: Installation }, StorageFailure | ValueFailure> =>
  Effect.gen(function* () {
    const { records, memory } = states
    const stored = yield* readRecord(records, "installation", recordKey(ref.key.area, ref.key.plugin))
    if (stored === undefined) {
      return yield* unknown(states, ref)
    }
    const installation = parseInstallation(stored.value)
    if (installation === undefined) {
      return yield* corrupt(states, ref)
    }
    const manifestKey = recordKey(ref.key.area, installation.digest)
    const known = memory.manifests.get(manifestKey)
    if (known !== undefined) {
      return { manifest: known, installation: { ...installation, revision: stored.revision } }
    }
    const found = yield* readRecord(records, "manifest", manifestKey)
    if (found === undefined) {
      return yield* records.failures.storage(new Error(`no manifest ${installation.digest}`))
    }
    const manifest = parseManifest(found.value)
    if (manifest === undefined) {
      return yield* corrupt(states, ref)
    }
    memory.manifests.set(manifestKey, manifest)
    return { manifest, installation: { ...installation, revision: stored.revision } }
  })

/** The record a reference names, by the manifest of the installation. */
export const findState = (states: States, ref: StateRef): Effect.Effect<StateTarget, StorageFailure | ValueFailure> =>
  Effect.gen(function* () {
    const { manifest, installation } = yield* manifestOf(states, ref)
    if (ref.installation !== undefined && (ref.installation.installationId !== installation.installationId ||
      ref.installation.generationId !== installation.generationId || ref.installation.data !== installation.data)) {
      return yield* states.records.failures.value(ref.state, ["installation changed"])
    }
    const declared = manifest.state.find((state) => state.id === ref.state)
    if (declared === undefined) {
      return yield* unknown(states, ref)
    }
    const address = stateAddress(declared, ref.subject, ref.itemKey)
    if ("problems" in address) {
      return yield* states.records.failures.value(ref.state, address.problems)
    }
    // Later steps work from the copy of the item key that was checked, never from the caller's object again.
    const { itemKey: _read, ...rest } = ref
    const pinned = address.item === "" ? rest : { ...rest, itemKey: parseJson(address.item) }
    return { ref: pinned, declared, installation, key: stateRecordKey(ref.key, installation.data, ref.state, address) }
  })

export const initialValue = (initial: Json): StateValue =>
  Object.freeze({ revision: 0, value: jsonCopy(initial), activity: undefined })

/** The value now: from memory for a session state, else from storage; no record means the initial value. */
export const validatedCurrentValue = (
  states: States,
  target: StateTarget,
): Effect.Effect<StateValue, StorageFailure | StateCorruptionFailure> => {
  const { declared, key, ref } = target
  if (declared.keep === "session") {
    return Effect.sync(() => states.memory.session.get(key) ?? initialValue(declared.initial))
  }
  return Effect.flatMap(readRecord(states.records, "state", key), (stored) => {
    if (stored === undefined) {
      return Effect.succeed(initialValue(declared.initial))
    }
    const parsed = parseState(stored.value)
    return parsed === undefined
      ? Effect.fail(states.records.failures.stateCorrupt(ref.state))
      : Effect.succeed(
          Object.freeze({ revision: stored.revision, value: jsonCopy(parsed.value), activity: parsed.activity }),
        )
  })
}

/** Write/watch retain their existing failure protocol; the read owner separately proves binding freshness. */
export const currentValue = (states: States, target: StateTarget): Effect.Effect<StateValue, StorageFailure | ValueFailure> =>
  validatedCurrentValue(states, target).pipe(Effect.catchTag("StateCorrupt", () => Effect.fail(corrupt(states, target.ref))))

/** The declaration of a state as installed now; `undefined` when the plugin is not installed. */
export const declaredState = (
  states: States,
  key: StateRef["key"],
  state: string,
): Effect.Effect<ManifestState | undefined, StorageFailure> =>
  Effect.gen(function* () {
    const stored = yield* readRecord(states.records, "installation", recordKey(key.area, key.plugin))
    if (stored === undefined || parseVacant(stored.value) !== undefined) {
      return void 0
    }
    const ref = { key, state, subject: { kind: "service", id: "" } } as const
    const { manifest, installation: _installation } = yield* manifestOf(states, ref).pipe(
      Effect.catchTag("InvalidValue", (error) => Effect.fail(states.records.failures.storage(error))),
    )
    return manifest.state.find((entry) => entry.id === state)
  })
