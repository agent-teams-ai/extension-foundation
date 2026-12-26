import { createInterface } from "node:readline";
import { HostError, openHost } from "@extension-foundation/host";
import { noteSaved } from "@notes/app-contract";
import Type from "typebox";
import { Compile } from "typebox/compile";
import { applicationCapabilities } from "./app.ts";
import { CommandError, commandTable, type Application, type Command } from "./commands.ts";
import { notesIn } from "./db/notes.ts";
import { killing } from "./db/kill.ts";
import { openDatabase } from "./db/orm.ts";
import { pluginFiles } from "./db/plugin-files.ts";
import { pluginStorage } from "./db/plugin-storage.ts";

// One JSON command per stdin line, one JSON reply per stdout line, logs on stderr.
// Usage: node main.ts <data directory>. The process ends when stdin ends.

const Identified = Compile(Type.Object({ id: Type.Number() }));
const Request = Compile(Type.Object({ id: Type.Number(), cmd: Type.String(), args: Type.Object({}) }));

function parse(line: string): unknown {
  try {
    return JSON.parse(line);
  } catch {
    return undefined;
  }
}

const refusal = (id: number | null, code: string, message: string, detail?: unknown) =>
  ({ id, ok: false, error: { code, message, ...(detail === undefined ? {} : { detail }) } });

async function answer(commands: ReadonlyMap<string, Command>, line: string): Promise<object> {
  const request = parse(line);
  if (!Identified.Check(request)) return refusal(null, "bad-request", "not a request with an id");
  if (!Request.Check(request)) return refusal(request.id, "bad-request", "cmd and args are required");
  const run = commands.get(request.cmd);
  if (run === undefined) return refusal(request.id, "bad-request", "unknown command");
  try {
    return { id: request.id, ok: true, result: await run(request.args) };
  } catch (error) {
    if (error instanceof CommandError) return refusal(request.id, error.code, error.message);
    if (error instanceof HostError) return refusal(request.id, error.code, error.message, error.detail);
    process.stderr.write(String(error) + "\n");
    return refusal(request.id, "failed", "the command failed");
  }
}

/** The database, the Host over it and the area of this application; `close` closes all, once. */
async function openApplication(directory: string): Promise<Application> {
  const orm = await openDatabase(directory);
  const notes = notesIn(orm);
  const host = await openHost({
    ...killing({ storage: pluginStorage(orm), files: pluginFiles(directory) }, process.env["NOTES_KILL"]),
    capabilities: applicationCapabilities(notes),
    events: [noteSaved],
    access: { mode: "test-allow-all" },
  });
  let closed: Promise<unknown> | undefined;
  const close = () => closed ??= host.close().finally(() => orm.close());
  return { notes, host, area: await host.area("notes"), close };
}

async function main(directory: string | undefined): Promise<void> {
  if (directory === undefined) throw new Error("usage: node main.ts <data directory>");
  const application = await openApplication(directory);
  try {
    const commands = commandTable(application);
    for await (const line of createInterface({ input: process.stdin, crlfDelay: Infinity })) {
      process.stdout.write(JSON.stringify(await answer(commands, line)) + "\n");
    }
  } finally {
    await application.close();
  }
}

await main(process.argv[2]);
