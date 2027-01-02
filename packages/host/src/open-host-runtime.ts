import { canonicalJson, operationShape } from "@extension-foundation/core"
import { Cause, Effect, Exit, Layer, Logger, ManagedRuntime } from "effect"
import { HostRoots, prepareHost } from "./composition/host.root.ts"
import { areaConnection } from "./composition/area-connection.ts"
import { hostCloser } from "./composition/close-host.ts"
import type { ApplicationEvents } from "./features/actions/composition/actions.contracts.ts"
import type { AreaCommands } from "./features/commands/contracts/commands.ts"
import { HostError } from "./features/commands/contracts/host-error.ts"
import type { DefinedCallable, In, Out, Json } from "@extension-foundation/core"
import { Type } from "typebox"
import { Value } from "typebox/value"
import type { HostOptions } from "./features/commands/contracts/host.ts"
import type { Area, Host } from "./public-host.ts"
import { hostError } from "./host-errors.ts"
import { isApplicationCollection } from "./application-collection.ts"
import type { Schedule } from "./features/running/contracts/schedule.ts"
import type { Send } from "./features/network/application/ports/request.ts"

// `defineEvent` keeps the id and the schema on the value; other described values are not events.
const eventsOf = (events: readonly object[]): ApplicationEvents =>
  events.map((event) => {
    if (!("kind" in event) || event.kind !== "event" || !("id" in event) || typeof event.id !== "string" || !("data" in event)) {
      throw new TypeError("\"events\" takes values made by defineEvent")
    }
    return { id: event.id, data: JSON.parse(JSON.stringify(event.data)) as ApplicationEvents[number]["data"] }
  })

type Run = <A, E>(work: Effect.Effect<A, E>, signal?: AbortSignal) => Promise<A>

type PermissionMethods = Pick<
  Area,
  | "questions" | "answer" | "permissions" | "allow" | "revoke" | "trust" | "settings" | "saveSettings" | "history"
  | "objectRemoved" | "objectRenamed"
>

const permissionsOf = (run: Run, commands: AreaCommands): PermissionMethods => ({
  questions: (by) => run(commands.questions(by)),
  answer: (question, answer, by, wider) => run(commands.answer(question, answer, by, wider)),
  permissions: (plugin, by) => run(commands.permissions(plugin, by)),
  allow: (plugin, grants, by) => run(commands.allow(plugin, grants, by)),
  revoke: (plugin, grants, by) => run(commands.revoke(plugin, grants, by)),
  trust: (plugin, on, by, everyone) => run(commands.trust(plugin, on, by, everyone)),
  settings: (plugin, by) => run(commands.settings(plugin, by)),
  saveSettings: (plugin, values, by, shown) => run(commands.saveSettings(plugin, values, by, shown)),
  history: (filter, limit, by) => run(commands.history(filter, limit, by)),
  objectRemoved: (object) => run(commands.objectRemoved(object)),
  objectRenamed: (from, to) => run(commands.objectRenamed(from, to)),
})

// The names of the commands are the names of the public methods; only `items` and `call` differ.
const areaOf = (run: Run, commands: AreaCommands, closed: () => boolean): Omit<Area, "connect"> => {
  const access = { connection: undefined, current: () => !closed() }
  const callTyped = async <O extends DefinedCallable>(operation: O, input: In<O>, by: Parameters<Area["call"]>[2], options?: Parameters<Area["call"]>[3]): Promise<Out<O>> => {
    const shape = operationShape(operation)
    if (!Value.Check(Type.Unsafe<Json>(shape.input), input)) {throw new HostError("bad-value")}
    const expected = { input: canonicalJson(shape.input), output: canonicalJson(shape.output) }
    const open = options?.open
    const value = await run(commands.call(shape.id, input, { by, ...(open === undefined ? {} : { open }), expected }), options?.signal)
    if (!Value.Check(Type.Unsafe<Out<O>>(shape.output), value)) {throw new HostError("bad-value")}
    return value
  }
  const area: Omit<Area, "connect"> = {
    preview: (source, by) => run(commands.preview(source, by, access)),
    install: (preview, by, choice) => run(commands.install(preview, by, choice ?? "fresh", access)),
    update: (preview, by) => run(commands.update(preview, by, access)),
    previewRollback: (plugin, by) => run(commands.previewRollback(plugin, by, access)),
    rollback: (preview, by, data) => run(commands.rollback(preview, by, data ?? "keep", access)),
    enable: (plugin, revision, by) => run(commands.enable(plugin, revision, by)),
    disable: (plugin, revision, by) => run(commands.disable(plugin, revision, by)),
    previewRemoval: (plugin, by) => run(commands.previewRemoval(plugin, by, access)),
    remove: (preview, by, choice) => run(commands.remove(preview, by, choice ?? "keep", access)),
    inspectChoice: (target, contribution, by) => run(commands.inspectChoice(target, contribution, by, access)),
    chooseReviewed: (preview, choice, by) => run(commands.chooseReviewed(preview, choice, by, access)),
    choose: (target, contribution, by) => run(commands.choose(target, contribution, by)),
    order: (target, contributions, by) => run(commands.order(target, contributions, by)),
    list: () => run(commands.list()),
    newerVersions: () => run(commands.newerVersions()),
    items: (place) => {
      if (closed()) {
        throw new HostError("host-closed")
      }
      return commands.items(place)
    },
    call: (operation, input, by, options) => {
      const open = options?.open
      return run(commands.call(operation, input, { by, ...(open === undefined ? {} : { open }) }), options?.signal)
    },
    callTyped,
    emit: (event, data, options) => run(commands.emit(event, data, options)),
    relations: () => run(commands.relations()),
    operation: (plugin, operation, by) => run(commands.operation(plugin, operation, by)),
    diagnostics: () => run(commands.diagnostics()),
    ...permissionsOf(run, commands),
  }
  return Object.freeze(area)
}

// Checked as values: JavaScript can call without them, whatever the types say.
const requirePorts = (options: unknown) => {
  const given = (options ?? {}) as Partial<Record<"rights" | "history" | "secrets", unknown>>
  const ports = [["rights", given.rights], ["history", given.history], ["secrets", given.secrets]] as const
  for (const [port, value] of ports) {
    if (typeof value !== "object" || value === null) {
      throw new HostError("port-required", { port })
    }
  }
}

/** Opens the Host of an application. */
export async function openHostRuntime<Services>(
  options: HostOptions, services: Layer.Layer<Services>, adapters: { readonly send: Send; readonly schedule: Schedule },
) {
  requirePorts(options)
  const prepared = await prepareHost()
  if (prepared.status !== "prepared") {
    throw new Error("the Host composition is invalid")
  }
  const { storage, files, capabilities, sources = [], events = [], applicationCollections = [], rights, history, secrets, network } = options
  const applicationEvents = eventsOf(events)
  const ids = new Set<string>()
  for (const collection of applicationCollections) {
    if (!isApplicationCollection(collection)) {throw new TypeError("applicationCollections requires applicationCollection declarations")}
    const key = JSON.stringify([collection.area, collection.id])
    if (ids.has(key) || capabilities.list().some((entry) => entry.id === collection.id)) {throw new HostError("application-owner-conflict")}
    ids.add(key)
  }
  const inputs = {
    storage: { "extension-foundation/host/storage": storage },
    files: { "extension-foundation/host/files": files },
    capabilities: { "extension-foundation/host/application-capabilities": capabilities },
    networkSend: { "extension-foundation/host/network-send": Object.freeze({ send: adapters.send }) },
    schedule: { "extension-foundation/host/schedule-source": Object.freeze({ schedule: adapters.schedule }) },
    networkAllow: { "extension-foundation/host/network-allow": [...(network?.allow ?? [])] },
    rights: { "extension-foundation/host/rights": rights },
    history: { "extension-foundation/host/plugin-history": history },
    secrets: { "extension-foundation/host/secret-store": secrets },
    events: { "extension-foundation/host/application-events": applicationEvents },
    collections: { "extension-foundation/host/application-collections": Object.freeze([...applicationCollections]) },
    sources: { "extension-foundation/host/package-sources": sources },
  }
  // The standard output belongs to the application: the warnings of the Host go to the error output.
  const toStderr = Layer.succeed(Logger.LogToStderr, true)
  const layer = prepared.prepared.layer(HostRoots, { inputs }).pipe(Layer.provideMerge(toStderr), Layer.provideMerge(services))
  const runtime = ManagedRuntime.make(layer)
  const start = await runtime.runPromiseExit(HostRoots)
  if (Exit.isFailure(start)) {
    const cause = Cause.squash(start.cause)
    const reasons = Cause.prettyErrors(start.cause)
    // A failed build has already unwound its scope; the runtime still owns disposal.
    try { await runtime.dispose() } catch (cleanup) {
      throw new AggregateError([...reasons, start.cause, cleanup], "Host startup cleanup failed", { cause: cleanup })
    }
    // A compound Cause can include a failed finalizer. Keep it visible to the caller.
    if (reasons.length !== 1 || Cause.hasInterrupts(start.cause)) {throw new AggregateError([...reasons, start.cause], "Host startup cleanup failed", { cause })}
    throw cause
  }
  const { commands, connections } = start.value
  let closing = false
  // Everything runs in the runtime; once it is gone, the answer is that the Host is closed.
  const run: Run = async (work, signal) => {
    if (closing || commands.closed()) {
      throw new HostError("host-closed")
    }
    const exit = await runtime.runPromiseExit(work, signal === undefined ? {} : { signal })
    if (Exit.isSuccess(exit)) {
      return exit.value
    }
    if (Cause.hasInterruptsOnly(exit.cause)) {
      throw new HostError(commands.closed() ? "host-closed" : "cancelled")
    }
    throw hostError(Cause.squash(exit.cause))
  }
  const areas = new WeakMap<AreaCommands, Area>()
  const close = hostCloser({
    stopAdmission: () => { closing = true },
    connections: () => runtime.runPromise(connections.close()),
    commands: () => runtime.runPromise(commands.close),
    dispose: () => runtime.dispose(),
  })
  const host = Object.freeze({
    area: async (id: string) => {
      const known = await run(commands.area(id))
      if (closing) {throw new HostError("host-closed")}
      const area = areas.get(known) ?? Object.freeze({ ...areaOf(run, known, () => closing || commands.closed()), ...areaConnection({ run, connections, area: id }) })
      areas.set(known, area)
      return area
    },
    close,
  } satisfies Host)
  return { host, run: <A, E>(work: Effect.Effect<A, E, Services>) => runtime.runPromise(work) }
}
