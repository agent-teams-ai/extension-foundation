import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readdir } from "node:fs/promises";
import {
  ArtifactError, createNodeArtifactVerifier, createWasmArtifactVerifier,
  type ArtifactErrorCode, type ArtifactRequest, type NodeArtifactTools, type Sha256,
} from "@extension-foundation/node-artifact";

type SerializedRequest = Omit<ArtifactRequest, "signatureBundle"> & { readonly signatureBytes: readonly number[] };
export interface WasmCaptureInputs {
  readonly tools: NodeArtifactTools;
  readonly stagingRoot: string;
  readonly candidates: readonly { readonly name: string; readonly request: SerializedRequest;
    readonly moduleDigest: Sha256; readonly byteLength: number }[];
  readonly refusals: readonly { readonly name: string; readonly request: SerializedRequest;
    readonly code: ArtifactErrorCode; readonly verifier: "wasm" | "esm" }[];
}

const digest = (bytes: Uint8Array) => "sha256:" + createHash("sha256").update(bytes).digest("hex");
const request = ({ signatureBytes, ...value }: SerializedRequest): ArtifactRequest =>
  ({ ...value, signatureBundle: Uint8Array.from(signatureBytes) });

/** Installed consumer captures bytes only; the outer TEST Host owns native invocation and grants. */
export async function captureWasm(input: WasmCaptureInputs) {
  const wasm = createWasmArtifactVerifier({ tools: input.tools, stagingRoot: input.stagingRoot });
  const esm = createNodeArtifactVerifier({ tools: input.tools, stagingRoot: input.stagingRoot });
  const refusals: { name: string; code: ArtifactErrorCode }[] = [];
  for (const control of input.refusals) {
    try {
      await (control.verifier === "wasm" ? wasm : esm).verify(request(control.request));
      assert.fail("An incompatible signed executable must not produce a capture");
    } catch (error) {
      assert.ok(error instanceof ArtifactError);
      assert.equal(error.code, control.code);
      refusals.push({ name: control.name, code: error.code });
    }
    assert.deepEqual(await readdir(input.stagingRoot), []);
  }
  const captures = [];
  for (const candidate of input.candidates) {
    const artifact = await wasm.verify(request(candidate.request));
    assert.deepEqual(Object.keys(artifact).sort(), ["copyModule", "facts", "readAsset"]);
    assert.equal(artifact.facts.executableProfile, "wasm-module-v1");
    assert.equal(artifact.facts.captureProfile, "wasm-module-v1");
    assert.equal(artifact.facts.digest, candidate.request.digest);
    assert.equal(artifact.facts.target, candidate.request.expected.target);
    assert.equal(artifact.facts.scope, candidate.request.expected.scope);
    assert.equal(artifact.facts.contract, candidate.request.expected.contract);
    assert.equal(artifact.facts.revision, candidate.request.expected.revision);
    assert.equal(artifact.facts.loader, candidate.request.expected.loader);
    assert.equal(artifact.facts.publisher, candidate.request.trustedPublisher.id);
    assert.equal(artifact.facts.publisherKeyDigest, candidate.request.trustedPublisher.keyDigest);
    assert.ok(Object.isFrozen(artifact.facts) && Object.isFrozen(artifact.facts.files));
    assert.deepEqual(artifact.facts.files, [{ path: "entry.wasm", kind: "module",
      digest: candidate.moduleDigest, size: candidate.byteLength }]);
    const original = artifact.copyModule();
    assert.equal(original.byteLength, candidate.byteLength);
    assert.equal(digest(original), candidate.moduleDigest);
    original.fill(255);
    const detached = artifact.copyModule();
    assert.equal(digest(detached), candidate.moduleDigest, "Caller mutation cannot change captured executable bytes");
    assert.ok(detached.buffer instanceof ArrayBuffer);
    const transferred = structuredClone(detached, { transfer: [detached.buffer] });
    assert.equal(detached.byteLength, 0);
    assert.equal(digest(transferred), candidate.moduleDigest);
    assert.equal(digest(artifact.copyModule()), candidate.moduleDigest, "Transfer does not detach the retained capture");
    captures.push({ name: candidate.name, facts: artifact.facts,
      moduleDigest: candidate.moduleDigest, bytes: Buffer.from(transferred).toString("base64") });
    assert.deepEqual(await readdir(input.stagingRoot), []);
  }
  return { profile: "installed-wasm-capture", captures, refusals, detachedCopies: captures.length,
    stagingEmpty: true, publicEntry: import.meta.resolve("@extension-foundation/node-artifact") };
}
