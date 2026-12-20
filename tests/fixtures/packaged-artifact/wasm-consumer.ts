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
  readonly signedAssets: { readonly request: SerializedRequest; readonly moduleDigest: Sha256; readonly byteLength: number;
    readonly files: readonly { readonly path: string; readonly content: string; readonly digest: Sha256 }[] };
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
  const withAssets = createWasmArtifactVerifier({ tools: input.tools, stagingRoot: input.stagingRoot, captureProfile: "wasm-module-assets-v1" });
  const signed = input.signedAssets;
  const artifact = await withAssets.verify(request(signed.request));
  assert.equal(artifact.facts.captureProfile, "wasm-module-assets-v1");
  assert.equal(artifact.facts.executableProfile, "wasm-module-v1");
  assert.equal(artifact.facts.digest, signed.request.digest);
  assert.equal(digest(artifact.copyModule()), signed.moduleDigest);
  assert.deepEqual(artifact.facts.files, [{ path: "entry.wasm", kind: "module", digest: signed.moduleDigest, size: signed.byteLength },
    ...signed.files.map(file => ({ path: file.path, kind: "asset", digest: file.digest, size: Buffer.byteLength(file.content) }))]);
  assert.ok(Object.isFrozen(artifact.facts) && Object.isFrozen(artifact.facts.files) && artifact.facts.files.every(Object.isFrozen));
  assert.deepEqual(await readdir(input.stagingRoot), []);
  for (const file of signed.files) {
    const bytes = artifact.readAsset(file.path);
    assert.equal(Buffer.from(bytes).toString("utf8"), file.content); assert.equal(digest(bytes), file.digest);
    bytes.fill(0);
    const detached = artifact.readAsset(file.path); assert.ok(detached.buffer instanceof ArrayBuffer);
    const transferred = structuredClone(detached, { transfer: [detached.buffer] });
    assert.equal(detached.byteLength, 0); assert.equal(digest(transferred), file.digest);
    assert.equal(digest(artifact.readAsset(file.path)), file.digest, "Asset mutation/transfer cannot change the signed retained bytes");
  }
  for (const path of ["entry.wasm", "missing.json", "../data/release.json"]) {
    assert.throws(() => artifact.readAsset(path), (error: unknown) => error instanceof ArtifactError && error.code === "artifact.input");
  }
  assert.deepEqual(await readdir(input.stagingRoot), []);
  const assetCapture = { artifactDigest: artifact.facts.digest, captureProfile: artifact.facts.captureProfile,
    moduleDigest: signed.moduleDigest, files: artifact.facts.files, detachedAssets: signed.files.length, stagingEmpty: true };
  return { profile: "installed-wasm-capture", captures, refusals, assetCapture, detachedCopies: captures.length,
    stagingEmpty: true, publicEntry: import.meta.resolve("@extension-foundation/node-artifact") };
}
