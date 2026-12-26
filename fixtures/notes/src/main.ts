import { createInterface } from "node:readline";
import { HostError, openHost } from "@extension-foundation/host";
import { noteSaved } from "@notes/app-contract";
import Type from "typebox";
import { Compile } from "typebox/compile";
import { applicationCapabilities, applicationRights } from "./app.ts";
import { CommandError, commandTable, local, type Application, type Command } from "./commands.ts";
import { pluginHistory } from "./db/history.ts";
import { secretStore } from "./db/secrets.ts";
import { faulty } from "./faults.ts";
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

const refusal = (id: number | null, code: string, message: string, more: { detail?: unknown; retry?: string } = {}) =>
  ({ id, ok: false, error: { code, message, ...more } });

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
    if (error instanceof HostError) {
      const { code, message, detail, retry } = error;
      return refusal(request.id, code, message,
        { ...(detail === undefined ? {} : { detail }), ...(retry === undefined ? {} : { retry }) });
    }
    process.stderr.write(String(error) + "\n");
    return refusal(request.id, "failed", "the command failed");
  }
}

/** The database, the Host over it and the area of this application; `close` closes all, once. */
async function openApplication(directory: string): Promise<Application> {
  const orm = await openDatabase(directory);
  const notes = notesIn(orm);
  const change = process.env["NOTES_APP"];
  const ports = killing({ storage: pluginStorage(orm), files: pluginFiles(directory) }, process.env["NOTES_KILL"]);
  const host = await openHost({
    storage: ports.storage,
    ...faulty({ history: pluginHistory(orm), files: ports.files }, process.env["NOTES_FAULT"]),
    capabilities: applicationCapabilities(notes, change),
    events: [noteSaved],
    rights: applicationRights(local.id, change),
    secrets: secretStore(orm, directory),
    network: { allow: (process.env["NOTES_ALLOW"] ?? "").split(",").filter(origin => origin !== "") },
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
