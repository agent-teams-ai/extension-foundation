import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { after, before } from "node:test";
import { installNotes, type Installation } from "./install.ts";

export let installation: Installation;

/** Installs the application and builds the plugins once for the tests of one file. */
export function installOnce(options: Parameters<typeof installNotes>[0] = {}): void {
  before(async () => {
    installation = await installNotes(options);
  });
  after(async () => {
    await installation?.dispose();
  });
}

export interface Reply {
  readonly id: number | null;
  readonly ok: boolean;
  readonly result?: unknown;
  readonly error?: { readonly code: string; readonly message: string; readonly detail?: unknown; readonly retry?: string };
}
export interface Request { readonly cmd: string; readonly args?: object }
export const request = (cmd: string, args: object = {}): Request => ({ cmd, args });

const environment = (env: Readonly<Record<string, string>>) => ({ ...process.env, ...env });

export function start(data: string, input: string, env: Readonly<Record<string, string>> = {}) {
  return spawnSync(process.execPath, [join(installation.app, "src/main.ts"), data], {
    input, encoding: "utf8", timeout: 10_000, env: environment(env),
  });
}

export const parsed = (stdout: string): readonly Reply[] =>
  stdout.split("\n").filter(line => line !== "").map(line => JSON.parse(line) as Reply);

/** One process: every line is sent, stdin ends and the process must exit by itself. */
export function lines(data: string, sent: readonly string[], env: Readonly<Record<string, string>> = {}): readonly Reply[] {
  const run = start(data, sent.map(line => line + "\n").join(""), env);
  assert.equal(run.status, 0, run.stderr);
  return parsed(run.stdout);
}

export const encoded = (requests: readonly Request[]): readonly string[] =>
  requests.map(({ cmd, args }, index) => JSON.stringify({ id: index + 1, cmd, args }));
export const session = (data: string, ...requests: readonly Request[]): readonly Reply[] => lines(data, encoded(requests));

export function result<T>(reply: Reply | undefined): T {
  assert.equal(reply?.ok, true, JSON.stringify(reply?.error));
  return reply.result as T;
}

export async function withData(body: (data: string) => void | Promise<void>): Promise<void> {
  const data = mkdtempSync(join(tmpdir(), "ef-notes-"));
  try {
    await body(data);
  } finally {
    rmSync(data, { recursive: true, force: true });
  }
}

/** A process that answers one request at a time, so that a test can act between two of them. */
export function conversation(data: string, env: Readonly<Record<string, string>> = {}, application = installation.app) {
  const child = spawn(process.execPath, [join(application, "src/main.ts"), data],
    { stdio: ["pipe", "pipe", "inherit"], timeout: 60_000, env: environment(env) });
  const replies = createInterface({ input: child.stdout })[Symbol.asyncIterator]();
  const exited = new Promise<{ readonly code: number | null; readonly signal: NodeJS.Signals | null }>(resolve => {
    child.once("exit", (code, signal) => resolve({ code, signal }));
  });
  let id = 0;
  return {
    exited,
    async send({ cmd, args }: Request): Promise<Reply> {
      child.stdin.write(JSON.stringify({ id: ++id, cmd, args }) + "\n");
      const next = await replies.next();
      assert.ok(next.done !== true, "the process ended");
      return JSON.parse(next.value) as Reply;
    },
    async kill(): Promise<void> {
      child.kill("SIGKILL");
      await exited;
    },
    async end(): Promise<void> {
      child.stdin.end();
      const { code } = await exited;
      assert.equal(code, 0);
    },
  };
}
