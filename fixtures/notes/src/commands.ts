import type { Area, Host } from "@extension-foundation/host";
import Type, { type Static, type TSchema } from "typebox";
import { Compile } from "typebox/compile";
import type { Notes } from "./db/notes.ts";

export type ErrorCode = "bad-request";
export class CommandError extends Error {
  readonly code: ErrorCode;
  constructor(code: ErrorCode, message: string) {
    super(message);
    this.code = code;
  }
}
export type Command = (args: unknown) => Promise<unknown>;

/** What the commands work with; `close` closes the Host and the database. */
export interface Application {
  readonly notes: Notes;
  readonly host: Host;
  readonly area: Area;
  readonly close: () => Promise<unknown>;
}

/** The one person of this single-user application. */
export const local = { kind: "person", id: "local" } as const;

function command<Args extends TSchema>(args: Args, run: (value: Static<Args>) => unknown): Command {
  const validator = Compile(args);
  return async value => {
    if (!validator.Check(value)) throw new CommandError("bad-request", "invalid arguments");
    return run(value);
  };
}

const Plugin = Type.Object({ plugin: Type.String(), revision: Type.Number() });
const Source = Type.Object({ source: Type.String() });
const Install = Type.Object({ preview: Type.String(), choice: Type.Optional(Type.Union([
  Type.Literal("fresh"), Type.Literal("reuse"), Type.Literal("delete"),
])) }, { additionalProperties: false });
const Named = Type.Object({ plugin: Type.String() });
const ObjectIdSchema = Type.Object({ type: Type.String(), id: Type.Array(Type.String()) }, { additionalProperties: false });
const Target = Type.Union([ObjectIdSchema, Type.Literal("every")]);
const Call = Type.Object({ operation: Type.String(), input: Type.Unknown() });

function pluginCommands({ area }: Application): readonly (readonly [string, Command])[] {
  return [
    ["preview", command(Source, ({ source }) => area.preview(source, local))],
    ["install", command(Install, ({ preview, choice }) => area.install(preview, local, choice ?? "fresh"))],
    ["update", command(Type.Object({ preview: Type.String() }, { additionalProperties: false }),
      ({ preview }) => area.update(preview, local))],
    ["previewRollback", command(Type.Object({ plugin: Type.String() }, { additionalProperties: false }),
      ({ plugin }) => area.previewRollback(plugin, local))],
    ["rollback", command(Type.Object({ preview: Type.String(), data: Type.Union([Type.Literal("keep"), Type.Literal("before-update")]) }, { additionalProperties: false }),
      ({ preview, data }) => area.rollback(preview, local, data))],
    ["operation", command(Type.Object({ plugin: Type.String(), operation: Type.String() }, { additionalProperties: false }),
      ({ plugin, operation }) => area.operation(plugin, operation, local))],
    ["enable", command(Plugin, ({ plugin, revision }) => area.enable(plugin, revision, local))],
    ["disable", command(Plugin, ({ plugin, revision }) => area.disable(plugin, revision, local))],
    ["previewRemoval", command(Type.Object({ plugin: Type.String() }, { additionalProperties: false }),
      ({ plugin }) => area.previewRemoval(plugin, local))],
    ["remove", command(Type.Object({ preview: Type.String(), choice: Type.Optional(Type.Union([Type.Literal("keep"), Type.Literal("delete")])) }, { additionalProperties: false }),
      ({ preview, choice }) => area.remove(preview, local, choice ?? "keep"))],
    ["choose", command(Type.Object({ target: Type.String(), contribution: Type.Optional(Type.String()) }),
      ({ target, contribution }) => area.choose(target, contribution, local))],
    ["call", command(Call, ({ operation, input }) => area.call(operation, input as Parameters<Area["call"]>[1], local))],
    ["emit", command(Type.Object({ event: Type.String(), data: Type.Unknown(), eventId: Type.String() }),
      ({ event, data, eventId }) => area.emit(event, data as Parameters<Area["emit"]>[1], { eventId, by: local }))],
    ["items", command(Type.Object({ place: Type.String() }), ({ place }) => area.items(place))],
    ["state", command(Type.Object({}), () => area.list())],
    ["explain", command(Type.Object({ plugin: Type.String() }),
      async ({ plugin }) => (await area.relations()).explain("plugin:" + plugin))],
    ["diagnostics", command(Type.Object({}), () => area.diagnostics())],
  ];
}

function permissionCommands({ area }: Application): readonly (readonly [string, Command])[] {
  const Grant = Type.Object({ contribution: Type.String(), target: Type.String(), object: Target,
    lasts: Type.Union([Type.Literal("session"), Type.Literal("always")]) });
  return [
    ["questions", command(Type.Object({}), () => area.questions(local))],
    ["answer", command(Type.Object({
      id: Type.String(), revision: Type.Integer({ minimum: 1 }),
      answer: Type.Union([Type.Literal("once"), Type.Literal("session"), Type.Literal("always"),
        Type.Literal("no"), Type.Literal("closed")]),
      wider: Type.Optional(Type.Object({ object: Type.Optional(Target), everyone: Type.Optional(Type.Literal(true)) },
        { additionalProperties: false })),
    }, { additionalProperties: false }),
      ({ id, revision, answer, wider }) => area.answer({ id, revision }, answer, local, wider))],
    ["permissions", command(Named, ({ plugin }) => area.permissions(plugin, local))],
    ["allow", command(Type.Object({ plugin: Type.String(), grants: Type.Array(Grant) }),
      ({ plugin, grants }) => area.allow(plugin, grants as Parameters<Area["allow"]>[1], local))],
    ["revoke", command(Type.Object({ plugin: Type.String(), grants: Type.Array(Type.String()) }),
      ({ plugin, grants }) => area.revoke(plugin, grants, local))],
    ["trust", command(Type.Object({ plugin: Type.String(), on: Type.Boolean() }),
      ({ plugin, on }) => area.trust(plugin, on, local))],
    ["history", command(Type.Object({ plugin: Type.Optional(Type.String()), object: Type.Optional(ObjectIdSchema),
      before: Type.Optional(Type.Number()), limit: Type.Optional(Type.Integer({ minimum: 1, maximum: 1000 })),
      cursor: Type.Optional(Type.Object({ scope: Type.String(), at: Type.Number(), id: Type.String() }, { additionalProperties: false })) },
    { additionalProperties: false }),
    ({ limit, ...filter }) => area.history(filter, limit ?? 100, local))],
    ["saveSettings", command(Type.Object({ plugin: Type.String(), values: Type.Object({}),
      shown: Type.Optional(Type.Record(Type.String(), Type.Array(Type.String()))) }),
      ({ plugin, values, shown }) =>
        area.saveSettings(plugin, values as Parameters<Area["saveSettings"]>[1], local, shown))],
  ];
}

/** A call that a test does not wait for: `begin` starts it, `finish` gives its outcome. */
function longCalls({ area }: Application): readonly (readonly [string, Command])[] {
  const running = new Map<number, Promise<() => unknown>>();
  return [
    ["begin", command(Call, ({ operation, input }) => {
      const call = running.size + 1;
      running.set(call, area.call(operation, input as Parameters<Area["call"]>[1], local).then(
        value => () => value,
        (error: unknown) => () => { throw error; },
      ));
      return { call };
    })],
    ["finish", command(Type.Object({ call: Type.Number() }), async ({ call }) => {
      const outcome = running.get(call);
      if (outcome === undefined) throw new CommandError("bad-request", "no such call");
      return (await outcome)();
    })],
  ];
}

export function commandTable(application: Application): ReadonlyMap<string, Command> {
  const { notes, area } = application;
  return new Map<string, Command>([
    ["note.add", command(Type.Object({ project: Type.String(), title: Type.String(), text: Type.String() }),
      async note => {
        const added = await notes.add(note);
        await area.emit("notes/note-saved", { id: added.id }, { eventId: added.id, by: local });
        return added;
      })],
    ["note.list", command(Type.Object({}), () => notes.list())],
    ["close", command(Type.Object({}), () => application.close())],
    ...pluginCommands(application),
    ...permissionCommands(application),
    ...longCalls(application),
  ]);
}
