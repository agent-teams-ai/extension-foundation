import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import {
  createNodeArtifactVerifier,
  type CapturedArtifactContent,
} from "@extension-foundation/node-artifact";
import type { FixtureInputs } from "./consumer.js";

function originalContent(content: CapturedArtifactContent, moduleBytes: readonly number[], oracle: string): void {
  const expected = [
    { path: "entry.mjs", kind: "module", bytes: Uint8Array.from(moduleBytes) },
    { path: "data/labels.json", kind: "asset", bytes: Buffer.from('{"prefix":"Published"}') },
  ];
  if (content.files.length !== expected.length || content.facts.files.length !== expected.length) assert.fail(oracle);
  for (const [index, wanted] of expected.entries()) {
    const file = content.files.at(index);
    const descriptor = content.facts.files.at(index);
    if (file === undefined || descriptor === undefined || file.path !== wanted.path
        || !isDeepStrictEqual([...file.bytes], [...wanted.bytes])
        || !isDeepStrictEqual(descriptor, {
          path: wanted.path, kind: wanted.kind, size: wanted.bytes.byteLength,
          digest: "sha256:" + createHash("sha256").update(wanted.bytes).digest("hex"),
        })) assert.fail(oracle);
  }
}

/** An installed-package consumer. Copying content must not evaluate even its trusted fixture module. */
export async function observeCopies(input: FixtureInputs, isolation: boolean) {
  const witness = { evaluations: 0, effects: 0 };
  Object.assign(globalThis, { efArtifactWitness: witness });
  const { signatureBytes, ...request } = input.good;
  const verified = await createNodeArtifactVerifier({
    tools: input.tools, stagingRoot: input.stagingRoot,
  }).verify({ ...request, signatureBundle: Uint8Array.from(signatureBytes) });
  assert.deepEqual(input.expectedModuleBytes.slice(0, 3), [0xef, 0xbb, 0xbf], "The signed source includes its original UTF-8 BOM");
  const first = verified.copyContent();
  originalContent(first, input.expectedModuleBytes, "ef.transfer.copy-content");
  assert.ok(Object.isFrozen(first) && Object.isFrozen(first.files));
  assert.ok(first.files.every(file => Object.isFrozen(file)));
  assert.equal(first.facts, verified.facts, "The existing deeply frozen verified facts retain their identity");
  const payload = { facts: first.facts, files: first.files.map(file => ({ path: file.path, bytes: [...file.bytes] })) };
  if (isolation) {
    for (const file of first.files) file.bytes.fill(0);
    originalContent(verified.copyContent(), input.expectedModuleBytes, "ef.transfer.copy-isolation");
    const second = verified.copyContent();
    const buffers = second.files.map(file => {
      assert.ok(file.bytes.buffer instanceof ArrayBuffer);
      return file.bytes.buffer;
    });
    const moved: CapturedArtifactContent = structuredClone(second, { transfer: buffers });
    assert.ok(second.files.every(file => file.bytes.byteLength === 0), "Structured clone actually transfers the returned buffers");
    originalContent(moved, input.expectedModuleBytes, "ef.transfer.clone-content");
    for (const file of moved.files) file.bytes.fill(0);
    originalContent(verified.copyContent(), input.expectedModuleBytes, "ef.transfer.clone-isolation");
    assert.equal(Buffer.from(verified.readAsset("data/labels.json")).toString("utf8"), '{"prefix":"Published"}');
  }
  assert.deepEqual(witness, { evaluations: 0, effects: 0 }, "ef.transfer.inert-copy");
  return { expected: structuredClone(verified.facts), payload, witness, resolved: import.meta.resolve("@extension-foundation/node-artifact") };
}

/** Preserve the original first assertion for the installed-byte control; native failures are never an oracle. */
export async function reportCopies(input: FixtureInputs, isolation: boolean): Promise<void> {
  try { console.log(JSON.stringify(await observeCopies(input, isolation))); }
  catch (error) {
    if (error instanceof assert.AssertionError) console.log(JSON.stringify({ kind: "assertion", code: error.code, message: error.message }));
    throw error;
  }
}
