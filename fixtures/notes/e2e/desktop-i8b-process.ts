import { open, realpath } from "node:fs/promises";
import { dirname, isAbsolute, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { Type, type Static } from "typebox";
import { Value } from "typebox/value";
import { openI8bNotes } from "./desktop-i8b-notes.ts";

const positive = Type.Integer({ minimum: 1, maximum: Number.MAX_SAFE_INTEGER });
const digest = Type.String({ pattern: "^sha256:[0-9a-f]{64}$" });
const configSchema = Type.Object({
  data: Type.String(),
  fixture: Type.Object({ archive: Type.String(), packageDigest: digest, contribution: Type.Literal("hana/desk/page"),
    target: Type.String(), view: Type.Literal(0), webPath: Type.String(), webDigest: digest, webSize: positive }, { additionalProperties: false }),
  scriptSha256: Type.String({ pattern: "^[0-9a-f]{64}$" }),
  actor: Type.Object({ kind: Type.Literal("person"), id: Type.Literal("local") }, { additionalProperties: false }),
  transport: Type.Object({ maxConnections: positive, maxIncomingBytes: positive, maxQueuedMessages: positive,
    maxQueuedBytes: positive, maxOutgoingBytes: positive, maxScriptBytes: positive }, { additionalProperties: false }),
  assetBudget: Type.Object({ maxBytes: positive, maxReads: positive, writerFrameBytes: positive }, { additionalProperties: false }),
}, { additionalProperties: false });
type Config = Static<typeof configSchema>;
const commandSchema = Type.Object({ kind: Type.Union([Type.Literal("stats"), Type.Literal("close")]) }, { additionalProperties: false });
const controlLimit = 65_536;

async function send(value: object): Promise<void> {
  const text = JSON.stringify(value) + "\n";
  if (Buffer.byteLength(text) > controlLimit) throw new Error("i8b-test-control-output-limit");
  await new Promise<void>((resolve, reject) => process.stdout.write(text, error => { if (error === null || error === undefined) resolve(); else reject(error); }));
}

async function loadScript(path: string, maximum: number): Promise<Uint8Array> {
  const file = await open(path, "r");
  try {
    const stat = await file.stat();
    if (!stat.isFile() || stat.size < 1 || stat.size > maximum) throw new Error("i8b-test-script-invalid");
    const bytes = Buffer.alloc(stat.size);
    let offset = 0;
    while (offset < bytes.length) {
      const result = await file.read(bytes, offset, bytes.length - offset, offset);
      if (result.bytesRead === 0) throw new Error("i8b-test-script-short");
      offset += result.bytesRead;
    }
    if ((await file.stat()).size !== stat.size) throw new Error("i8b-test-script-changed");
    return bytes;
  } finally { await file.close(); }
}

async function start(config: Config) {
  const installedApp = await realpath(join(dirname(fileURLToPath(import.meta.url)), ".."));
  if (!isAbsolute(config.data) || !isAbsolute(config.fixture.archive)) throw new Error("i8b-test-path-invalid");
  const archive = await realpath(config.fixture.archive);
  const packed = await realpath(join(dirname(installedApp), "plugins", "packed"));
  const local = relative(packed, archive);
  if (local === "" || local === ".." || local.startsWith(".." + sep) || isAbsolute(local)) throw new Error("i8b-test-archive-invalid");
  const scriptPath = join(installedApp, "e2e", "w1-browser-page.js");
  if (await realpath(scriptPath) !== scriptPath) throw new Error("i8b-test-script-path-invalid");
  const script = await loadScript(scriptPath, config.transport.maxScriptBytes);
  const owner = await openI8bNotes({ installedApp, data: config.data, fixture: { ...config.fixture, archive }, script,
    scriptSha256: config.scriptSha256, actors: [config.actor], transport: config.transport, assetBudget: config.assetBudget });
  const session = owner.sessions[0];
  if (owner.sessions.length !== 1 || session === undefined) { await owner.close(); throw new Error("i8b-test-session-invalid"); }
  try { await send({ kind: "ready", origin: owner.origin, cookieName: owner.cookieName, session: session.value }); }
  catch (error) {
    try { await owner.close(); } catch (cleanup) { throw new AggregateError([error, cleanup], "i8b-test-ready-cleanup-failed"); }
    throw error;
  }
  return owner;
}

let phase: "configuration" | "startup" | "active" | "closing" = "configuration";
async function main(): Promise<void> {
  let owner: Awaited<ReturnType<typeof start>> | undefined;
  let complete = false;
  let carry = "";
  const decoder = new TextDecoder("utf-8", { fatal: true });
  try {
    for await (const chunk of process.stdin) {
      if (!Buffer.isBuffer(chunk) || chunk.length > controlLimit) throw new Error("i8b-test-control-input-limit");
      carry += decoder.decode(chunk, { stream: true });
      if (Buffer.byteLength(carry) > controlLimit) throw new Error("i8b-test-control-input-limit");
      let at = carry.indexOf("\n");
      while (at >= 0) {
        const line = carry.slice(0, at); carry = carry.slice(at + 1);
        const value: unknown = JSON.parse(line);
        if (owner === undefined) {
          if (!Value.Check(configSchema, value)) throw new Error("i8b-test-config-invalid");
          phase = "startup";
          owner = await start(value);
          phase = "active";
        } else {
          if (!Value.Check(commandSchema, value)) throw new Error("i8b-test-command-invalid");
          if (value.kind === "stats") await send({ kind: "stats", connections: owner.connections(), reads: owner.reads(), usage: owner.usage() });
          else { phase = "closing"; await owner.close(); await send({ kind: "closed", connections: owner.connections(), reads: owner.reads(), usage: owner.usage() }); complete = true; return; }
        }
        at = carry.indexOf("\n");
      }
    }
    if (carry + decoder.decode() !== "") throw new Error("i8b-test-control-truncated");
    throw new Error("i8b-test-control-closed-without-close");
  } finally {
    if (owner !== undefined && !complete) await owner.close();
  }
}

void main().catch(async () => {
  process.exitCode = 1;
  try { await send({ kind: "failed", code: `i8b-test-${phase}-failed` }); } catch { /* stdout is already unavailable */ }
});
