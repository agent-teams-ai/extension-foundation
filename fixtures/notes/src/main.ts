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
import { closeDatabase, openDatabase } from "./db/orm.ts";
import { pluginFiles } from "./db/plugin-files.ts";
import { pluginStorage } from "./db/plugin-storage.ts";
import { connectionLines } from "./connections.ts";
import { connectionOutput } from "./connection-output.ts";
import { applicationCloser } from "./close-application.ts";
import type { PageData } from "./page-data.ts";
import type { Json } from "@extension-foundation/core";
import { connectionAccount } from "./profile.ts";

const isObject = (value: Json): value is { readonly [name: string]: Json } => value !== null && typeof value === "object" && !Array.isArray(value);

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
async function openApplication(directory: string): Promise<Application & { readonly connections: ReturnType<typeof connectionLines> | undefined }> {
  const account = connectionAccount(process.env["EF_NOTES_PROFILE"]);
  const orm = await openDatabase(directory);
  const stored = notesIn(orm);
  let connections: ReturnType<typeof connectionLines> | undefined;
  let noteRevision = 0;
  const notes = { list: stored.list, add: async (input: Parameters<typeof stored.add>[0]) => {
    const result = await stored.add(input);
    const revision = ++noteRevision;
    const items = await stored.list();
    if (revision === noteRevision) connections?.publish({ kind: "notes", items }, local.id);
    return result;
  } };
  const change = process.env["NOTES_APP"];
  const ports = killing({ storage: pluginStorage(orm), files: pluginFiles(directory, orm) }, process.env["NOTES_KILL"]);
  const host = await openHost({
    storage: ports.storage,
    ...faulty({ history: pluginHistory(orm), files: ports.files }, process.env["NOTES_FAULT"]),
    capabilities: applicationCapabilities(notes, change, async (_id, input, origin) => {
      if (!isObject(input) || typeof input.title !== "string") throw new TypeError("invalid notification");
      if (origin.signal.aborted) throw new Error("cancelled");
      const data: PageData = { kind: "notification", title: input.title,
        ...(input.open !== undefined && isObject(input.open) && typeof input.open.target === "string" && input.open.input !== undefined
          ? { open: { target: input.open.target, input: input.open.input } } : {}),
      };
      connections?.publish(data, input.to === "me" ? origin.subject.id : local.id);
      return null;
    }),
    events: [noteSaved],
    rights: applicationRights(local.id, change),
    secrets: secretStore(orm, directory),
    network: { allow: (process.env["NOTES_ALLOW"] ?? "").split(",").filter(origin => origin !== "") },
  });
  const area = await host.area("notes");
  const output = process.argv[3] === "--connections" ? connectionOutput(process.stdout, () => {
    process.exitCode = 1; void connections?.close(); process.stdin.destroy();
  }) : undefined;
  connections = output === undefined ? undefined : connectionLines({ area, by: account,
    display: { ordinaryDraftFields: [{ plugin: "hana/desk", state: "hana/desk/draft", field: "/text" }] },
    send: output.send,
  });
  if (account.id === local.id) connections?.publish({ kind: "notes", items: await notes.list() }, local.id);
  const close = applicationCloser({ before: async () => {
    const report = await (connections?.close() ?? Promise.resolve({ complete: true, settled: true, debts: [] }));
    if (report.settled) output?.close();
    return report;
  },
    host: host.close, database: () => closeDatabase(orm),
  });
  return { notes, host, area, close, connections };
}

async function main(directory: string | undefined): Promise<void> {
  if (directory === undefined) throw new Error("usage: node main.ts <data directory>");
  const application = await openApplication(directory);
  const connections = application.connections;
  try {
    const commands = commandTable(application);
    for await (const line of createInterface({ input: process.stdin, crlfDelay: Infinity })) {
      if (connections === undefined) process.stdout.write(JSON.stringify(await answer(commands, line)) + "\n");
      else await connections.receive(line);
    }
  } finally {
    const report = await application.close();
    if (typeof report === "object" && report !== null && "settled" in report && report.settled !== true) {
      process.stderr.write('{"code":"notes-cleanup-pending"}\n');
      process.exitCode = 1;
    }
  }
}

await main(process.argv[2]);
