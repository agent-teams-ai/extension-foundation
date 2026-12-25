import Type, { type Static, type TSchema } from "typebox";
import { Compile } from "typebox/compile";
import type { Notes } from "./db/notes.ts";

export type ErrorCode = "bad-request" | "not-available" | "failed";
export class CommandError extends Error {
  readonly code: ErrorCode;
  constructor(code: ErrorCode, message: string) {
    super(message);
    this.code = code;
  }
}
export type Command = (args: unknown) => Promise<unknown>;

function command<Args extends TSchema>(args: Args, run: (value: Static<Args>) => Promise<unknown>): Command {
  const validator = Compile(args);
  return async value => {
    if (!validator.Check(value)) throw new CommandError("bad-request", "invalid arguments");
    return run(value);
  };
}

/** These need the plugin Host, which this application does not have yet. */
const unavailable = ["install", "enable", "disable", "remove", "choose", "call", "emit", "items", "state",
  "explain", "close"];

export function commandTable(notes: Notes): ReadonlyMap<string, Command> {
  const table = new Map<string, Command>([
    ["note.add", command(
      Type.Object({ project: Type.String(), title: Type.String(), text: Type.String() }), notes.add)],
    ["note.list", command(Type.Object({}), () => notes.list())],
  ]);
  for (const name of unavailable) {
    table.set(name, () => Promise.reject(new CommandError("not-available", name + " is not available")));
  }
  return table;
}
