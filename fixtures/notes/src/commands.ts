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

function pluginCommands({ area }: Application): readonly (readonly [string, Command])[] {
  return [
    ["preview", command(Source, ({ source }) => area.preview(source))],
    ["install", command(Source, async ({ source }) => area.install(await area.preview(source), local))],
    ["enable", command(Plugin, ({ plugin, revision }) => area.enable(plugin, revision))],
    ["disable", command(Plugin, ({ plugin, revision }) => area.disable(plugin, revision))],
    ["remove", command(Type.Object({ plugin: Type.String(), revision: Type.Number(),
      data: Type.Optional(Type.Union([Type.Literal("keep"), Type.Literal("delete")])) }),
      ({ plugin, revision, data }) => area.remove(plugin, revision, data ?? "keep"))],
    ["choose", command(Type.Object({ target: Type.String(), contribution: Type.Optional(Type.String()) }),
      ({ target, contribution }) => area.choose(target, contribution))],
    ["call", command(Type.Object({ operation: Type.String(), input: Type.Unknown() }),
      ({ operation, input }) => area.call(operation, input as Parameters<Area["call"]>[1], local))],
    ["emit", command(Type.Object({ event: Type.String(), data: Type.Unknown(), eventId: Type.String() }),
      ({ event, data, eventId }) => area.emit(event, data as Parameters<Area["emit"]>[1], { eventId, by: local }))],
    ["items", command(Type.Object({ place: Type.String() }), ({ place }) => area.items(place))],
    ["state", command(Type.Object({}), () => area.list())],
    ["explain", command(Type.Object({ plugin: Type.String() }),
      async ({ plugin }) => (await area.relations()).explain("plugin:" + plugin))],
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
  ]);
}
