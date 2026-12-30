import type { PageCommands } from "./contracts.ts"
import type { ClientConnection } from "./connection.ts"
import type { PageAnswers, PageRequests } from "../features/connections/contracts/messages.ts"

export function pageCommands(connection: ClientConnection): PageCommands {
  const ask = <K extends keyof PageRequests>(command: K, args: PageRequests[K]): Promise<PageAnswers[K]> =>
    connection.ask(command, args, command === "callFrom" || command === "runPrepared").promise.then(value => value as PageAnswers[K])
  return Object.freeze({
    preview: args => ask("preview", args), install: args => ask("install", args),
    update: args => ask("update", args),
    previewRollback: args => ask("previewRollback", args), rollback: args => ask("rollback", args),
    previewRemoval: args => ask("previewRemoval", args), remove: args => ask("remove", args),
    operation: args => ask("operation", args), history: args => ask("history", args),
    enable: args => ask("enable", args), disable: args => ask("disable", args),
    inspectChoice: args => ask("inspectChoice", args), chooseReviewed: args => ask("chooseReviewed", args),
    choose: args => ask("choose", args), order: args => ask("order", args),
    answer: args => ask("answer", args), allow: args => ask("allow", args),
    revoke: args => ask("revoke", args), trust: args => ask("trust", args),
    saveSettings: args => ask("saveSettings", args),
    callFrom: args => ask("callFrom", args), runPrepared: args => ask("runPrepared", args),
    arrange: args => ask("arrange", args),
  } satisfies PageCommands)
}
