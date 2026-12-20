import { createHash, randomUUID } from "node:crypto";
import { mkdir, writeFile, readFile, readdir, lstat, rm } from "node:fs/promises";
import { isAbsolute, join } from "node:path";

export interface FiniteCommandPort {
  (command: string, args: readonly string[], options: {
    readonly cwd: string; readonly timeout: number; readonly maxBuffer: number;
  }): Promise<{ readonly stdout: string; readonly stderr: string }>;
}
export interface TitleCleanupObligation {
  readonly schemaVersion: 1;
  readonly operationId: string;
  readonly operation: "compile" | "execute";
  readonly containerName: string;
  readonly imageId: `sha256:${string}`;
  readonly scratchDirectory: string;
}
export interface TitleTestRuntime {
  readonly runFile: FiniteCommandPort;
  readonly scratchRoot: string;
  readonly imageId: `sha256:${string}`;
  readonly dockerPath: string;
  /** Caller-owned durable TEST Host/LMU debt record; acknowledgment precedes effects. */
  readonly recordCleanupObligation: (obligation: TitleCleanupObligation) => Promise<void>;
  /** Called only after actual container absence and owned scratch cleanup. */
  readonly settleCleanupObligation: (obligation: TitleCleanupObligation) => Promise<void>;
}
export interface CompiledTitleRule {
  readonly bytes: Uint8Array;
  readonly digest: `sha256:${string}`;
  readonly compileUs: number;
}
export type TitleOutcome =
  | { readonly status: "returned"; readonly result: "fits" | "remark" }
  | { readonly status: "refused"; readonly phase: string; readonly reason: string };
export type TitleRuntimeErrorReason = "invalid-profile" | "input-contract" | "module-digest-mismatch" | "worker-failed" | "output-contract" | "cleanup-unknown" | "compile-refused" | "cancelled" | "journal-refused";
export class TitleRuntimeError extends Error {
  readonly reason: TitleRuntimeErrorReason;
  readonly cleanupObligation: TitleCleanupObligation | undefined;
  constructor(reason: TitleRuntimeErrorReason, obligation?: TitleCleanupObligation) {
    super(`TEST title runtime: ${reason}`);
    this.reason = reason;
    this.cleanupObligation = obligation;
  }
}
const digest = (bytes: Uint8Array): `sha256:${string}` => `sha256:${createHash("sha256").update(bytes).digest("hex")}`;
const object = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === "object" && !Array.isArray(v);
const label = "ef-title-run-20261220";
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/u;
function profile(context: TitleTestRuntime): void {
  if (!/^sha256:[a-f0-9]{64}$/u.test(context.imageId) || !isAbsolute(context.scratchRoot) || !isAbsolute(context.dockerPath)) throw new TitleRuntimeError("invalid-profile");
}
function command(context: TitleTestRuntime, args: readonly string[], maxBuffer = 4096) {
  return context.runFile(context.dockerPath, args, { cwd: context.scratchRoot, timeout: 15000, maxBuffer });
}
function validateObligation(context: TitleTestRuntime, o: TitleCleanupObligation): void {
  profile(context);
  if (o.schemaVersion !== 1 || !uuid.test(o.operationId) || !["compile", "execute"].includes(o.operation)
    || o.imageId !== context.imageId || o.containerName !== `ef-title-run-test-${o.operationId}`
    || o.scratchDirectory !== join(context.scratchRoot, `title-${o.operationId}`)) throw new TitleRuntimeError("invalid-profile");
}
async function cleanupScratch(o: TitleCleanupObligation): Promise<void> {
  let stat: Awaited<ReturnType<typeof lstat>>;
  try { stat = await lstat(o.scratchDirectory); }
  catch (e: unknown) { if (object(e) && e.code === "ENOENT") return; throw e; }
  if (!stat.isDirectory() || stat.isSymbolicLink()) throw new TitleRuntimeError("cleanup-unknown", o);
  const files = await readdir(o.scratchDirectory);
  if (files.length === 0) { await rm(o.scratchDirectory, {recursive: true}); return; }
  if (files.some(name => !["owner.json", "title.wat", "title.wasm", "title.txt"].includes(name)) || !files.includes("owner.json")) throw new TitleRuntimeError("cleanup-unknown", o);
  const marker: unknown = JSON.parse(await readFile(join(o.scratchDirectory, "owner.json"), "utf8"));
  if (!object(marker) || Object.keys(marker).length !== Object.keys(o).length || Object.entries(o).some(([key, value]) => marker[key] !== value)) throw new TitleRuntimeError("cleanup-unknown", o);
  await rm(o.scratchDirectory, {recursive: true});
}
async function reconcile(context: TitleTestRuntime, o: TitleCleanupObligation, pendingWait?: Promise<{readonly stdout: string; readonly stderr: string}>): Promise<void> {
  validateObligation(context, o);
  try {
    const query = ["ps", "-a", "--filter", `name=^/${o.containerName}$`, "--format", "{{.ID}}"];
    const listed = (await command(context, query)).stdout.trim();
    if (listed !== "") {
      if (!/^[a-f0-9]{12,64}$/u.test(listed)) throw new TitleRuntimeError("cleanup-unknown", o);
      const raw: unknown = JSON.parse((await command(context, ["inspect", o.containerName], 32768)).stdout);
      const d: unknown = Array.isArray(raw) && raw.length === 1 ? raw[0] : undefined;
      if (!object(d) || d.Name !== `/${o.containerName}` || !object(d.Config) || d.Config.Image !== o.imageId
        || !object(d.Config.Labels) || d.Config.Labels["agent-teams.test"] !== label || !object(d.State)) throw new TitleRuntimeError("cleanup-unknown", o);
      if (d.State.Running === true) await command(context, ["kill", o.containerName]);
      if (d.State.Status !== "created") {
        const completion = await (pendingWait ?? command(context, ["wait", o.containerName]));
        if (!/^\d{1,3}$/u.test(completion.stdout.trim())) throw new TitleRuntimeError("cleanup-unknown", o);
        const stopped: unknown = JSON.parse((await command(context, ["inspect", "--format", "{{json .State}}", o.containerName])).stdout);
        if (!object(stopped) || stopped.Running !== false || stopped.Status !== "exited") throw new TitleRuntimeError("cleanup-unknown", o);
      }
      await command(context, ["rm", o.containerName]);
      if ((await command(context, query)).stdout.trim() !== "") throw new TitleRuntimeError("cleanup-unknown", o);
    }
    await cleanupScratch(o);
    await context.settleCleanupObligation(o);
  } catch { throw new TitleRuntimeError("cleanup-unknown", o); }
}
/** Reconcile exact caller-owned cleanup debt. Never creates or reruns business work. */
export async function reconcileTitleCleanup(context: TitleTestRuntime, obligation: TitleCleanupObligation): Promise<void> {
  const captured: TitleCleanupObligation = Object.freeze({schemaVersion: obligation.schemaVersion,
    operationId: obligation.operationId, operation: obligation.operation,
    containerName: obligation.containerName, imageId: obligation.imageId,
    scratchDirectory: obligation.scratchDirectory});
  await reconcile(Object.freeze({...context}), captured);
}

async function invoke(context: TitleTestRuntime, inputs: Readonly<Record<string, Uint8Array>>, worker: "compile" | "worker", signal?: AbortSignal): Promise<unknown> {
  if (signal?.aborted) throw new TitleRuntimeError("cancelled");
  context = Object.freeze({...context});
  profile(context);
  const id = randomUUID();
  const obligation: TitleCleanupObligation = Object.freeze({schemaVersion: 1, operationId: id,
    operation: worker === "compile" ? "compile" : "execute", containerName: `ef-title-run-test-${id}`,
    imageId: context.imageId, scratchDirectory: join(context.scratchRoot, `title-${id}`)});
  // Durable caller ACK precedes every directory/container effect, no transaction spans execution.
  try { await context.recordCleanupObligation(obligation); }
  catch { throw new TitleRuntimeError("journal-refused", obligation); }
  let pendingWait: Promise<{readonly stdout: string; readonly stderr: string}> | undefined;
  let onAbort: (() => void) | undefined;
  try {
    await mkdir(obligation.scratchDirectory, {mode: 0o700});
    await writeFile(join(obligation.scratchDirectory, "owner.json"), JSON.stringify(obligation), {mode: 0o600, flag: "wx"});
    const mounts: string[] = [];
    for (const [filename, bytes] of Object.entries(inputs)) {
      const path = join(obligation.scratchDirectory, filename);
      await writeFile(path, bytes, {mode: 0o644, flag: "wx"});
      mounts.push("--mount", `type=bind,source=${path},target=/input/${filename},readonly`);
    }
    await command(context, ["create", "--name", obligation.containerName, "--label", `agent-teams.test=${label}`, "--pull", "never", "--network", "none", "--read-only",
      "--user", "65534:65534", "--cap-drop", "ALL", "--security-opt", "no-new-privileges=true",
      "--memory", "128m", "--memory-swap", "128m", "--cpus", "1", "--pids-limit", "16",
      "--ulimit", "cpu=3:3", "--ulimit", "core=0:0", "--ulimit", "nofile=64:64",
      "--tmpfs", "/tmp:rw,noexec,nosuid,size=1048576", ...mounts,
      obligation.imageId, "timeout", "--signal=KILL", "5", `/app/ef-title-${worker}`]);
    if (signal?.aborted) throw new TitleRuntimeError("cancelled");
    await command(context, ["start", obligation.containerName]);
    pendingWait = command(context, ["wait", obligation.containerName]);
    const cancellation = new Promise<never>((_resolve, reject) => {
      onAbort = () => reject(new TitleRuntimeError("cancelled"));
      signal?.addEventListener("abort", onAbort, {once: true});
      if (signal?.aborted) onAbort();
    });
    const completion = await Promise.race([pendingWait, cancellation]);
    const state: unknown = JSON.parse((await command(context, ["inspect", "--format", "{{json .State}}", obligation.containerName])).stdout);
    if (!object(state) || state.Running !== false || state.Status !== "exited" || state.ExitCode !== 0 || completion.stdout.trim() !== "0") throw new TitleRuntimeError("worker-failed");
    const captured = await command(context, ["logs", obligation.containerName], worker === "compile" ? 131072 : 4096);
    if (captured.stderr !== "" || captured.stdout.trim().split(/\r?\n/u).length !== 1) throw new TitleRuntimeError("output-contract");
    if (signal?.aborted) throw new TitleRuntimeError("cancelled");
    return JSON.parse(captured.stdout) as unknown;
  } catch (error: unknown) {
    if (error instanceof TitleRuntimeError) throw error;
    throw new TitleRuntimeError("worker-failed");
  } finally {
    if (onAbort !== undefined) signal?.removeEventListener("abort", onAbort);
    // This awaited close may replace any outcome with explicit cleanup debt.
    await reconcile(context, obligation, pendingWait);
  }
}
export async function compileTitleRule(context: TitleTestRuntime, source: string): Promise<CompiledTitleRule> {
  if (Buffer.byteLength(source, "utf8") > 4096) throw new TitleRuntimeError("input-contract");
  const reply = await invoke(context, { "title.wat": Buffer.from(source, "utf8") }, "compile");
  if (object(reply) && reply.status === "refused") throw new TitleRuntimeError("compile-refused");
  if (!object(reply) || reply.status !== "compiled" || typeof reply.moduleBase64 !== "string" || typeof reply.moduleBytes !== "number" || typeof reply.compileUs !== "number" || !Number.isSafeInteger(reply.compileUs) || reply.compileUs < 0 || reply.moduleBase64.length > 87384) throw new TitleRuntimeError("output-contract");
  const bytes = Buffer.from(reply.moduleBase64, "base64");
  if (bytes.length > 65536 || bytes.length !== reply.moduleBytes || bytes.toString("base64") !== reply.moduleBase64) throw new TitleRuntimeError("output-contract");
  return { bytes, digest: digest(bytes), compileUs: reply.compileUs };
}
export async function executeTitleRule(context: TitleTestRuntime, module: Pick<CompiledTitleRule, "bytes" | "digest">, title: string, signal?: AbortSignal): Promise<TitleOutcome> {
  const bytes = Uint8Array.from(module.bytes);
  if (bytes.length > 65536 || Buffer.byteLength(title, "utf8") > 256) throw new TitleRuntimeError("input-contract");
  if (digest(bytes) !== module.digest) throw new TitleRuntimeError("module-digest-mismatch");
  const raw = await invoke(context, { "title.wasm": bytes, "title.txt": Buffer.from(title, "utf8") }, "worker", signal);
  const reply: unknown = object(raw) && object(raw.outcome) ? raw.outcome : raw;
  if (!object(reply)) throw new TitleRuntimeError("output-contract");
  if (reply.status === "returned" && (reply.result === "fits" || reply.result === "remark")) return { status: "returned", result: reply.result };
  if (reply.status === "refused" && typeof reply.phase === "string" && ["input", "preflight", "build", "call", "output"].includes(reply.phase) && typeof reply.reason === "string" && ["input-too-large", "module-too-large", "unsupported-abi", "build-refused", "fuel-exhausted", "execution-refused", "output-contract"].includes(reply.reason)) return { status: "refused", phase: reply.phase, reason: reply.reason };
  throw new TitleRuntimeError("output-contract");
}
