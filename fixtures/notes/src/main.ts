import { createInterface } from "node:readline";
import { pathToFileURL } from "node:url";
import { HostError } from "@extension-foundation/host";
import Type from "typebox";
import { Compile } from "typebox/compile";
import { CommandError, commandTable, type Command } from "./commands.ts";
import { openApplication, StartupCleanupPending, StartupCleanupUnresolved } from "./application.ts";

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

export async function main(directory: string | undefined, testProject?: NonNullable<Parameters<typeof openApplication>[1]>["testProject"]): Promise<boolean> {
  if (directory === undefined) throw new Error("usage: node main.ts <data directory>");
  let application: Awaited<ReturnType<typeof openApplication>>;
  try { application = await openApplication(directory, { connections: process.argv[3] === "--connections", ...(testProject === undefined ? {} : { testProject }) }); }
  catch (error) {
    if (error instanceof StartupCleanupUnresolved) {
      process.stderr.write('{"code":"notes-startup-cleanup-unresolved"}\n');
      for await (const _line of createInterface({ input: process.stdin, crlfDelay: Infinity })) { /* no commands were admitted */ }
      error.keepGuard();
      throw error.cause;
    }
    if (!(error instanceof StartupCleanupPending)) throw error;
    process.stderr.write('{"code":"notes-startup-cleanup-pending"}\n');
    try {
      // The normal input owner keeps the existing close handle until caller shutdown.
      for await (const _line of createInterface({ input: process.stdin, crlfDelay: Infinity })) { /* no commands were admitted */ }
    } finally {
      try {
        const report = await error.close();
        if (!report.complete || !report.settled) process.stderr.write('{"code":"notes-cleanup-pending"}\n');
      } catch { process.stderr.write('{"code":"notes-cleanup-pending"}\n'); }
    }
    throw error.cause;
  }
  const connections = application.connections;
  let completed = false;
  try {
    const commands = commandTable(application);
    for await (const line of createInterface({ input: process.stdin, crlfDelay: Infinity })) {
      if (connections === undefined) process.stdout.write(JSON.stringify(await answer(commands, line)) + "\n");
      else await connections.receive(line);
    }
  } finally {
    const report = await application.close();
    completed = report.complete && report.settled;
    if (typeof report === "object" && report !== null && "settled" in report && report.settled !== true) {
      process.stderr.write('{"code":"notes-cleanup-pending"}\n');
      process.exitCode = 1;
    }
  }
  return completed;
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) await main(process.argv[2]);
