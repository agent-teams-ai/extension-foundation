import { CallError, createViewContext } from "@extension-foundation/core/run"
import type { Ui } from "@extension-foundation/core/ui"
import type { Json, ViewSnapshot } from "@extension-foundation/core"
import type { ObjectId } from "../features/commands/contracts/host.ts"
import type { ViewItem } from "./contracts.ts"
import type { ClientConnection } from "./connection.ts"
import type { Topics } from "./topics.ts"

interface OwnedView { readonly reference: string; readonly current: () => boolean; readonly close: () => void; readonly disconnect: () => void }
export function viewAttachments(options: {
  readonly connection: ClientConnection; readonly topics: Topics
  readonly current: (item: ViewItem) => boolean; readonly open: () => readonly ObjectId[]
}) {
  const attachments = new Set<OwnedView>()
  let sequence = 0
  const view = (item: ViewItem, input: Json, ui: Ui) => {
    if (!options.current(item)) { throw new CallError("unavailable", "never") }
    const lifetime = new AbortController()
    const owner = `view:${++sequence}`
    let abortFailure: CallError | undefined
    const calls = new Set<() => void>()
    const states = new Set<() => void>()
    const attachment = createViewContext({
      uses: item.uses, input, ui, signal: lifetime.signal, abortFailure: () => abortFailure,
      from: { ...item.from, plugin: item.plugin, version: item.version, contribution: item.contribution },
      ...(item.settings === undefined ? {} : { settings: item.settings }),
      ports: {
        call: (target, value) => {
          if (!options.current(item)) { return Promise.reject(new CallError("unavailable", "never")) }
          const flight = options.connection.ask("callFrom", { from: item.from, target, input: value, open: options.open() }, true)
          calls.add(flight.cancel)
          void flight.promise.then(() => calls.delete(flight.cancel), () => calls.delete(flight.cancel))
          return flight.promise
        },
        state: (state, key, initial) => {
          const source = options.topics.get<ViewSnapshot<Json>>({ part: "state", from: item.from, state, ...(key === undefined ? {} : { key }) }, true, owner, () => ({ value: initial, drafts: [] }))
          states.add(source.close)
          return { read: () => { const value = source.live.read(); return value === undefined ? initial : value.value },
            snapshot: () => source.live.read() ?? { value: initial }, watch: source.live.watch }
        },
      },
    })
    const owned: OwnedView = { reference: item.from.reference, current: () => options.current(item), disconnect: () => {
      abortFailure = new CallError("failed", "never", { reason: "connection" })
      owned.close()
    }, close: () => {
      if (!attachments.delete(owned)) { return }
      // Close core's facade first: late local callbacks cannot start another flight.
      lifetime.abort(); attachment.close()
      for (const stop of states) { stop() }
      for (const cancel of calls) { cancel() }
    } }
    attachments.add(owned)
    return Object.freeze({ ctx: attachment.ctx, close: owned.close })
  }
  return { view,
    disconnect: () => { for (const attachment of attachments) { attachment.disconnect() } },
    invalidate: (references?: ReadonlySet<string>) => {
      for (const attachment of attachments) { if (references === undefined || !references.has(attachment.reference) || !attachment.current()) { attachment.close() } }
    },
  }
}
