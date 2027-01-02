import type { Json } from "@extension-foundation/core"
import { Effect } from "effect"
import type { Storage } from "../ports/storage.ts"
import { arrangement, parsePlaces, recordKey } from "../../domain/arrangement.ts"
import type { Arrangement } from "../../domain/arrangement.ts"
interface Failures<E> { readonly storage: (cause: unknown) => E; readonly invalid: () => E }
export const placesOf = <E>(storage: Storage, failures: Failures<E>) => {
  const read = (key: string) => Effect.tryPromise({ try: () => storage.read("places", key), catch: failures.storage }).pipe(
    Effect.flatMap((record) => {
      const places = record === undefined ? {} : parsePlaces(record.value)
      return places === undefined ? Effect.fail(failures.storage(new Error("corrupt places"))) : Effect.succeed({ record, places })
    }),
  )
  return {
    read: (area: string, person: string, place: string) => Effect.map(read(recordKey(area, person)), ({ places }) => new Map(Object.entries(places)).get(place) ?? { hidden: [], order: [] }),
    save: (area: string, person: string, place: string, value: Arrangement) => Effect.gen(function* () {
      if (place.length === 0 || place.length > 512 || !arrangement(value)) {return yield* Effect.fail(failures.invalid())}
      const key = recordKey(area, person)
      for (let attempt = 0; attempt < 16; attempt += 1) {
        const held = yield* read(key)
        if (!Object.hasOwn(held.places, place) && Object.keys(held.places).length >= 200) {return yield* Effect.fail(failures.invalid())}
        const rows = new Map(Object.entries(held.places))
        rows.set(place, value)
        const places = Object.fromEntries([...rows].map(([name, row]): [string, Json] =>
          [name, { hidden: [...row.hidden], order: [...row.order] }]))
        const saved = yield* Effect.tryPromise({ try: () => storage.save({ kind: "places", key, value: places, expected: held.record?.revision ?? "absent" }), catch: failures.storage })
        if (saved.saved) {return}
      }
      return yield* Effect.fail(failures.storage(new Error("places keep changing")))
    }),
  }
}
