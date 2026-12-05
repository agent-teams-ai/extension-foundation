import assert from "node:assert/strict";
import { mkdir, readFile, realpath, writeFile } from "node:fs/promises";
import { dirname, join, sep } from "node:path";
import { execPath } from "node:process";
import { fileURLToPath } from "node:url";
import { runFile, sha256 } from "./native-tools.ts";

const record = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

interface TransferPayload {
  facts: unknown;
  files: { path: string; bytes: number[] }[];
}

interface CopiedContent {
  readonly expected: unknown;
  readonly payload: TransferPayload;
  readonly resolved: string;
}

async function copiedContent(directory: string, isolation: boolean): Promise<CopiedContent> {
  const result = await runFile(execPath, ["--input-type=module", "-e",
    'import { reportCopies } from "./output/content-copy.js"; import { inputs } from "./output/inputs.js"; await reportCopies(inputs, process.argv[1] === "isolation");',
    isolation ? "isolation" : "baseline"], { cwd: directory, timeout: 60_000, maxBuffer: 1024 * 1024 });
  const value: unknown = JSON.parse(result.stdout);
  assert.ok(record(value) && typeof value.resolved === "string" && record(value.payload));
  assert.deepEqual(value.witness, { evaluations: 0, effects: 0 }, "Copying must not evaluate or invoke the artifact");
  const payload = value.payload;
  assert.ok(Array.isArray(payload.files));
  const files = payload.files.map((item: unknown) => {
    assert.ok(record(item) && typeof item.path === "string" && Array.isArray(item.bytes));
    const bytes = item.bytes.map((byte: unknown) => {
      assert.ok(typeof byte === "number" && Number.isInteger(byte) && byte >= 0 && byte <= 255);
      return byte;
    });
    return { path: item.path, bytes };
  });
  return { expected: value.expected, payload: { facts: payload.facts, files }, resolved: value.resolved };
}

async function receive(directory: string, name: string, payload: TransferPayload): Promise<unknown> {
  const path = join(directory, "transfer", name + ".json");
  await writeFile(path, JSON.stringify(payload), { flag: "wx", mode: 0o600 });
  const execution = await runFile(execPath, ["output/content-recipient.js", "transfer/expected.json", path],
    { cwd: directory, timeout: 30_000, maxBuffer: 1024 * 1024 });
  const value: unknown = JSON.parse(execution.stdout);
  return value;
}

async function useful(directory: string, name: string, payload: TransferPayload): Promise<void> {
  assert.deepEqual(await receive(directory, name, payload), {
    outcome: "accepted", result: { title: "Привет Мир 🚀", slug: "привет-мир-🚀" },
    witness: { evaluations: 1, effects: 1 },
  }, "The real recipient must execute the checked detached module and produce useful Unicode behavior");
}

async function rejectCorruption(directory: string, original: TransferPayload): Promise<readonly string[]> {
  const cases: readonly { name: string; code: string; change: (payload: TransferPayload) => void }[] = [
    { name: "module-substitution", code: "bytes", change: value => {
      const module = value.files.at(0); assert.ok(module); module.bytes.fill(0);
    } },
    { name: "asset-substitution", code: "bytes", change: value => {
      const asset = value.files.at(1); assert.ok(asset); asset.bytes.fill(0);
    } },
    { name: "missing-module", code: "closure", change: value => { value.files.splice(0, 1); } },
    { name: "missing-asset", code: "closure", change: value => { value.files.splice(1, 1); } },
    { name: "duplicate-module", code: "closure", change: value => {
      const module = value.files.at(0); assert.ok(module); value.files[1] = structuredClone(module);
    } },
    { name: "duplicate-asset", code: "closure", change: value => {
      const asset = value.files.at(1); assert.ok(asset); value.files[0] = structuredClone(asset);
    } },
    { name: "extra-file", code: "closure", change: value => { value.files.push({ path: "extra.json", bytes: [] }); } },
    { name: "reordered-closure", code: "closure", change: value => { value.files.reverse(); } },
    { name: "facts-substitution", code: "facts", change: value => {
      assert.ok(record(value.facts)); value.facts.digest = "sha256:" + "0".repeat(64);
    } },
  ];
  for (const item of cases) {
    const payload = structuredClone(original);
    item.change(payload);
    assert.deepEqual(await receive(directory, item.name, payload),
      { outcome: "refused", code: item.code, witness: { evaluations: 0, effects: 0 } }, item.name);
  }
  return cases.map(item => item.name);
}

async function rejectAlias(directory: string): Promise<void> {
  let failure: unknown;
  try { await copiedContent(directory, true); }
  catch (error) { failure = error; }
  assert.ok(failure instanceof Error && "code" in failure && failure.code === 1
    && "signal" in failure && failure.signal === null && "killed" in failure && failure.killed === false
    && "stdout" in failure && typeof failure.stdout === "string", "The control needs the original normal child failure, never a timeout/import/setup refusal");
  const primary: unknown = JSON.parse(failure.stdout);
  assert.deepEqual(primary, { kind: "assertion", code: "ERR_ASSERTION", message: "ef.transfer.copy-isolation" });
}

async function aliasControl(directory: string, resolved: string) {
  const entry = await realpath(fileURLToPath(resolved));
  assert.ok(entry.startsWith(join(directory, "node_modules") + sep), "The mutation must target the actual installed archive");
  const path = join(dirname(dirname(entry)), "dist", "features", "verified-artifact", "evaluate.js");
  const original = await readFile(path, "utf8");
  const needle = "Uint8Array.from(bytes)";
  assert.equal(original.split(needle).length, 2, "The exact emitted copy must have one mutation site");
  const mutated = original.replace(needle, "bytes");
  let failed = false;
  let failure: unknown;
  try {
    await writeFile(path, mutated);
    assert.equal(await readFile(path, "utf8"), mutated, "The defect must be present in the installed emitted bytes");
    const baseline = await copiedContent(directory, false);
    await useful(directory, "mutated-useful-baseline", baseline.payload);
    await rejectAlias(directory);
  } catch (error) { failed = true; failure = error; }
  try {
    await writeFile(path, original);
    assert.equal(await readFile(path, "utf8"), original, "The installed bytes must be restored exactly");
  } catch (cleanup) {
    throw new AggregateError(failed ? [failure, cleanup] : [cleanup], "Installed content-copy control restoration failed");
  }
  if (failed) throw failure;
  const restored = await copiedContent(directory, true);
  await useful(directory, "restored-useful", restored.payload);
  return { defect: "original-buffer-alias", original: sha256(original), mutated: sha256(mutated),
    usefulBaseline: true, firstOracle: "ef.transfer.copy-isolation", restored: true };
}

/** Existing native campaign: the recipient receives data, never the verified capability or an evaluator callback. */
export async function qualifyContentTransfer(directory: string) {
  const copied = await copiedContent(directory, true);
  await mkdir(join(directory, "transfer"));
  await writeFile(join(directory, "transfer", "expected.json"), JSON.stringify(copied.expected), { flag: "wx", mode: 0o600 });
  await useful(directory, "pristine-useful", copied.payload);
  const refusals = await rejectCorruption(directory, copied.payload);
  const control = await aliasControl(directory, copied.resolved);
  return { rawUtf8Bom: true, cloneTransfer: true, inertCopy: true, recipientRefusals: refusals, control };
}
