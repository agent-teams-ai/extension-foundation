import { Effect } from "effect"
import type { Starting } from "../records/cause.ts"
import type { Guarding } from "../records/guard.ts"
import type { Grant, Item, Permissions, Question, Summary } from "../ports/permissions.ts"
import type { Installations } from "../ports/records.ts"

/** What the commands about permissions, questions and settings work with. */
export interface Deciding<
  Held extends Grant = Grant,
  Open extends Question = Question,
  Entry = unknown,
  Listed extends Item = Item,
> extends Starting, Guarding {
  readonly installations: Installations
  readonly permissions: Permissions<Held, Open, Entry>
  readonly neighbours: { readonly summary: Summary<Listed> }
  readonly capabilities: { readonly list: () => readonly { readonly id: string; readonly parts?: readonly string[] }[] }
}

/** The key of an installed plugin, or `not-found`. */
export const installed = ({ installations, failures }: Deciding, area: string, plugin: string) =>
  Effect.gen(function* () {
    const key = { area, plugin }
    if ((yield* installations.get(key)) === undefined) {
      return yield* Effect.fail(failures.notFound(plugin))
    }
    return key
  })
