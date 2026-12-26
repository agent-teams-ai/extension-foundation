import { implement } from "@get-modular/effect"
import { Effect } from "effect"
import { StorageFailed } from "../../installations/contracts/errors.ts"
import { lineIdOf, newLineId } from "../adapters/line-id.ts"
import type { Book } from "../application/records/book.ts"
import { lastAttempt } from "../application/records/waiting.ts"
import { decided } from "../application/use-cases/decided.ts"
import { finish } from "../application/use-cases/finish.ts"
import { listActivities } from "../application/use-cases/list-activities.ts"
import { start } from "../application/use-cases/start.ts"
import type { History } from "../contracts/history.ts"
import type { HistoryPorts } from "./history.contracts.ts"
import { historyDeclaration } from "./history.declaration.ts"

export const historyModule = implement<HistoryPorts>()(historyDeclaration, (dependencies) =>
  Effect.gen(function* () {
    const { "plugin-history": store, installations, diagnostics } = dependencies
    const book: Book = {
      store,
      installations,
      diagnostics,
      failures: { storage: (cause) => new StorageFailed({ cause }) },
      newId: newLineId,
      idOf: lineIdOf,
      scope: yield* Effect.scope,
      open: new Map(),
      waiting: new Map(),
      areas: new Set(),
    }
    yield* Effect.addFinalizer(() => lastAttempt(book))
    const history: History = Object.freeze({
      start: (line) => start(book, line),
      finish: (activity, result) => finish(book, activity, result),
      decided: (line) => decided(book, line),
      activities: (filter, limit) => listActivities(book, filter, limit),
    } satisfies History)
    return { instance: history, capabilities: { "extension-foundation/host/history": history } }
  }),
)
