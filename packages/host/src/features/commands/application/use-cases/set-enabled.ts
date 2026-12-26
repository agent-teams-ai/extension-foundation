import { Effect } from "effect"
import type { AreaState } from "../records/area-state.ts"
import { flag } from "../records/flag.ts"
import type { Changing, Target } from "../records/flag.ts"
import { settle } from "./settle.ts"

export function setEnabled<Ports, Relations, Entry>(
  changing: Changing<Ports, Relations, Entry>,
  state: AreaState,
  change: Target & { readonly enabled: boolean },
) {
  return Effect.flatMap(flag(changing, state, change), () => settle(changing, state))
}
