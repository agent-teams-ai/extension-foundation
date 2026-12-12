import assert from "node:assert/strict";
import { mkdir, readdir } from "node:fs/promises";
import { join } from "node:path";
import type { VerifiedWasmArtifactFacts } from "@extension-foundation/node-artifact";
import { artifactEnvironment } from "./artifact-publication.ts";
import { runFile } from "./native-tools.ts";

export interface CapturedWasm {
  readonly name: string;
  readonly facts: VerifiedWasmArtifactFacts;
  readonly moduleDigest: string;
  readonly bytes: string;
}

const inputBytes = (left: number, right: number): Buffer => {
  const bytes = Buffer.alloc(8);
  bytes.writeUInt32LE(left, 0);
  bytes.writeUInt32LE(right, 4);
  return bytes;
};
const base = { schemaVersion: 1, profile: "extism-u32-sum-v1" };
const object = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);
function returnedSum(value: unknown): number {
  assert.ok(object(value) && value.status === "returned" && object(value.result));
  assert.ok(typeof value.result.sum === "number" && Number.isSafeInteger(value.result.sum)
    && value.result.sum >= 0 && value.result.sum <= 8_589_934_590);
  return value.result.sum;
}
const refusal = (phase: string, reason: string) => ({ ...base, status: "refused", phase, reason });

/** One TEST Host uses the established finite runner and enforces its current receiver grant. */
export async function qualifyNativeWasm(executable: string, captures: readonly CapturedWasm[], directory: string) {
  await mkdir(directory);
  const captured = new Map(captures.map(value => [value.name, value]));
  const good = captured.get("sum");
  assert.ok(good);
  let granted = true;
  let calls = 0;
  const effects: number[] = [];
  const environment = { ...artifactEnvironment(), EXTISM_DEBUG: "1",
    EXTISM_COREDUMP: join(directory, "unexpected.core"), EXTISM_MEMDUMP: join(directory, "unexpected.memory") };
  const invoke = async (candidate: CapturedWasm, input: Uint8Array, bytes = candidate.bytes, digest = candidate.moduleDigest) => {
    if (!granted) return { status: "refused", phase: "authority", reason: "denied" };
    assert.equal(candidate.facts.target, "wasm32/extism-v1");
    assert.equal(candidate.facts.scope, "example/publishing");
    assert.equal(candidate.facts.contract, "compute/u32-sum");
    assert.equal(candidate.facts.revision, 1);
    assert.equal(candidate.facts.loader, "extism-u32-sum-v1");
    calls++;
    const execution = await runFile(executable, ["run", digest, bytes, Buffer.from(input).toString("base64")],
      { cwd: directory, env: environment, timeout: 15_000, maxBuffer: 4_096 });
    assert.equal(execution.stderr, "", "Handled native outcomes never emit upstream diagnostics");
    assert.ok(Buffer.byteLength(execution.stdout) <= 2_048);
    assert.equal(execution.stdout.trim().split(/\r?\n/u).length, 1);
    const result: unknown = JSON.parse(execution.stdout);
    return result;
  };
  const returned = (sum: number) => ({ ...base, moduleDigest: good.moduleDigest, status: "returned", result: { sum } });
  const vectors = [
    { left: 7, right: 3, sum: 10 },
    { left: 0, right: 0, sum: 0 },
    { left: 4_294_967_295, right: 1, sum: 4_294_967_296 },
    { left: 4_294_967_295, right: 4_294_967_295, sum: 8_589_934_590 },
  ];
  for (const vector of vectors) assert.deepEqual(await invoke(good, inputBytes(vector.left, vector.right)), returned(vector.sum));
  granted = false;
  const beforeDenied = calls;
  const denied = await invoke(good, inputBytes(7, 3));
  assert.deepEqual(denied, { status: "refused", phase: "authority", reason: "denied" });
  assert.equal(calls, beforeDenied, "Denied Host admission never delegates to native execution");
  granted = true;
  const outstanding = invoke(good, inputBytes(7, 3));
  // The native request has been delegated but not observed complete. The actual
  // protected receiver must use current authority after its useful computation.
  granted = false;
  const staleResult = await outstanding;
  assert.deepEqual(staleResult, returned(10));
  const receive = (sum: number) => {
    if (!granted) return false;
    effects.push(sum);
    return true;
  };
  assert.equal(receive(returnedSum(staleResult)), false);
  assert.deepEqual(effects, []);
  granted = true;
  const currentResult = await invoke(good, inputBytes(7, 3));
  assert.deepEqual(currentResult, returned(10));
  assert.equal(receive(returnedSum(currentResult)), true);
  assert.deepEqual(effects, [10]);

  const refused: { name: string; phase: string; reason: string }[] = [];
  const expect = async (name: string, phase: string, reason: string) => {
    const candidate = captured.get(name);
    assert.ok(candidate, `Missing actual signed native specimen: ${name}`);
    assert.deepEqual(await invoke(candidate, inputBytes(7, 3)), refusal(phase, reason));
    refused.push({ name, phase, reason });
  };
  for (const name of ["wrong-export", "wrong-signature", "forbidden-import", "memory"]) {
    await expect(name, "preflight", "unsupported-abi");
  }
  for (const name of ["start", "initialize", "ctors", "hs-init", "entry-start"]) {
    await expect(name, "preflight", "initialization-forbidden");
  }
  for (const name of ["malformed", "float"]) await expect(name, "preflight", "invalid-wasm");
  await expect("nonzero-status", "call", "execution-refused");
  await expect("wrong-output", "output", "output-contract");
  await expect("fuel", "call", "fuel-exhausted");
  // The original exhausted child has exited through runFile, before another
  // native process performs useful work. No timeout/retry result is substituted.
  assert.deepEqual(await invoke(good, inputBytes(7, 3)), returned(10));

  const corrupted = Buffer.from(good.bytes, "base64");
  assert.ok(corrupted.length > 8);
  const lastByte = corrupted.at(-1);
  assert.ok(lastByte !== undefined);
  corrupted.writeUInt8(lastByte ^ 1, corrupted.length - 1);
  assert.notEqual(corrupted.toString("base64"), good.bytes);
  assert.deepEqual(await invoke(good, inputBytes(7, 3), corrupted.toString("base64")),
    refusal("input", "module-digest-mismatch"));
  assert.deepEqual(await invoke(good, inputBytes(7, 3), good.bytes, "sha256:" + "0".repeat(64)),
    refusal("input", "module-digest-mismatch"));
  assert.deepEqual(await invoke(good, Uint8Array.of(1)), refusal("input", "input-contract"));
  assert.deepEqual(await invoke(good, inputBytes(7, 3), good.bytes + "\n"), refusal("input", "invalid-invocation"));
  assert.deepEqual(await readdir(directory), [], "The pure native profile produces no ambient debug/cache files");
  return { profile: "signed-capture-to-finite-native", vectors, refused, deniedBeforeNative: true,
    revokedOutstandingReceiver: false, effects, nativeCommands: calls,
    exhaustionFollowedByHealthyProcess: true, captureDigestSubstitutionRefused: true,
    processCompletionOwner: "node-or-bun", ambientDebugFiles: 0 };
}
