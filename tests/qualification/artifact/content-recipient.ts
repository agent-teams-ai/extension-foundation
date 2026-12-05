import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { isDeepStrictEqual } from "node:util";

const record = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

class TransferRefusal extends Error {
  constructor(readonly code: "facts" | "closure" | "bytes") { super("ef.transfer." + code); }
}

function checkedFile(value: unknown, descriptor: unknown): { path: string; bytes: Uint8Array } {
  assert.ok(record(descriptor) && typeof descriptor.path === "string" && typeof descriptor.size === "number"
    && typeof descriptor.digest === "string", "Trusted fixture descriptor is malformed");
  if (!record(value) || !isDeepStrictEqual(Object.keys(value).sort(), ["bytes", "path"])
      || value.path !== descriptor.path || !Array.isArray(value.bytes)) throw new TransferRefusal("closure");
  if (value.bytes.length !== descriptor.size) throw new TransferRefusal("bytes");
  const values: readonly unknown[] = value.bytes;
  const bytes = Uint8Array.from(values, (byte: unknown) => {
    if (typeof byte !== "number" || !Number.isInteger(byte) || byte < 0 || byte > 255) throw new TransferRefusal("bytes");
    return byte;
  });
  if ("sha256:" + createHash("sha256").update(bytes).digest("hex") !== descriptor.digest) throw new TransferRefusal("bytes");
  return { path: descriptor.path, bytes };
}

/** TEST receiver only: expected facts come separately from the trusted fixture Host, not from the payload. */
function capturedEntry(value: unknown, expected: unknown): Uint8Array {
  assert.ok(record(expected) && Array.isArray(expected.files) && typeof expected.entry === "string", "Fixture admission facts are required");
  if (!record(value) || !isDeepStrictEqual(Object.keys(value).sort(), ["facts", "files"])
      || !isDeepStrictEqual(value.facts, expected)) throw new TransferRefusal("facts");
  if (!Array.isArray(value.files) || value.files.length !== expected.files.length) throw new TransferRefusal("closure");
  const descriptors: readonly unknown[] = expected.files;
  const received: readonly unknown[] = value.files;
  let entry: Uint8Array | undefined;
  for (const [index, descriptor] of descriptors.entries()) {
    const file = checkedFile(received.at(index), descriptor);
    if (file.path === expected.entry) entry = file.bytes;
  }
  if (entry === undefined) throw new TransferRefusal("closure");
  return entry;
}

async function observe(value: unknown, expected: unknown) {
  const witness = { evaluations: 0, effects: 0 };
  Object.assign(globalThis, { efArtifactWitness: witness });
  let bytes: Uint8Array;
  try { bytes = capturedEntry(value, expected); }
  catch (error) {
    if (!(error instanceof TransferRefusal)) throw error;
    return { outcome: "refused", code: error.code, witness };
  }
  // An ordinary trusted Node child is a byte-transfer witness, never an isolation or custody profile.
  // Import the same local byte snapshot just compared with trusted facts; no source path is reopened.
  const valueModule: unknown = await import("data:text/javascript;base64," + Buffer.from(bytes).toString("base64"));
  assert.ok(record(valueModule) && typeof valueModule.publish === "function");
  const result: unknown = valueModule.publish("Привет Мир 🚀");
  assert.deepEqual(result, { title: "Привет Мир 🚀", slug: "привет-мир-🚀" });
  assert.deepEqual(witness, { evaluations: 1, effects: 1 });
  return { outcome: "accepted", result, witness };
}

const [expectedPath, payloadPath] = process.argv.slice(2);
assert.ok(expectedPath && payloadPath && process.argv.length === 4, "The fixture supplies exactly two owned content files");
const expected: unknown = JSON.parse(await readFile(expectedPath, "utf8"));
const payload: unknown = JSON.parse(await readFile(payloadPath, "utf8"));
console.log(JSON.stringify(await observe(payload, expected)));
