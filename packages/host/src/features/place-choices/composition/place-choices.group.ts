import { group } from "@get-modular/effect"
import { placeChoicesModule } from "./place-choices.module.ts"
export const placeChoicesGroup = group("extension-foundation/host/place-choices", [placeChoicesModule])
