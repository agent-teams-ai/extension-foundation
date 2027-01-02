import { implement } from "@get-modular/effect"
import { Effect } from "effect"
import { InvalidValue, StorageFailed } from "../../installations/contracts/errors.ts"
import { placesOf } from "../application/use-cases/places.ts"
import type { PlaceChoices } from "../contracts/place-choices.ts"
import { changesOf } from "./changes.ts"
import type { PlaceChoicesPorts } from "./place-choices.contracts.ts"
import { placeChoicesDeclaration } from "./place-choices.declaration.ts"
export const placeChoicesModule = implement<PlaceChoicesPorts>()(placeChoicesDeclaration, ({ storage }) => Effect.sync(() => {
  const changes = changesOf("place-choices")
  const places = placesOf<StorageFailed | InvalidValue>(storage, {
    storage: (cause) => new StorageFailed({ cause }),
    invalid: () => new InvalidValue({ target: "places", problems: ["invalid personal arrangement"] }),
  })
  const choices: PlaceChoices = {
    read: (area, by, place) => by.kind === "person" ? places.read(area, by.id, place).pipe(Effect.catchTag("InvalidValue", Effect.die)) : Effect.succeed({ hidden: [], order: [] }),
    save: (area, by, place, value) => by.kind !== "person" ? Effect.fail(new InvalidValue({ target: "places", problems: ["person required"] })) : places.save(area, by.id, place, value).pipe(Effect.tap(() => changes.emit(area))),
    changes: changes.watch,
  }
  return { instance: choices, capabilities: { "extension-foundation/host/place-choices": choices } }
}))
