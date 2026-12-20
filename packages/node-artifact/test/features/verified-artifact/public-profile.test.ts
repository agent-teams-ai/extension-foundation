import { equal, fail, ok, rejects, throws } from "node:assert/strict";
import childProcess from "node:child_process";
import fs from "node:fs/promises";
import { syncBuiltinESMExports } from "node:module";
import { arch, platform } from "node:process";
import test from "node:test";
import { ArtifactError, createNodeArtifactVerifier, createWasmArtifactVerifier, type ArtifactRequest, type NodeArtifactOptions } from "../../../src/features/verified-artifact/index.ts";

const options: NodeArtifactOptions = {
  tools: {
    oras: { path: "/not-acquired/oras", digest: `sha256:${"0".repeat(64)}` },
    cosign: { path: "/not-acquired/cosign", digest: `sha256:${"0".repeat(64)}` },
  },
  stagingRoot: "/not-acquired/staging",
};

test("public artifact errors preserve their failure category and diagnostic name", () => {
  equal(new ArtifactError("artifact.input", "Invalid selected input").code, "artifact.input");
  equal(new ArtifactError("artifact.input", "Invalid selected input").name, "ArtifactError");
});

test("the public factory admits its execution profile and bounds the native command deadline before IO", () => {
  if (platform === "linux" && arch === "x64") {
    const verifier = createNodeArtifactVerifier(options);
    equal(typeof verifier.verify, "function");
    ok(Object.isFrozen(verifier));
    for (const commandTimeoutMs of [0, -1, 60_001, Infinity, NaN, 0.5]) {
      throws(() => createNodeArtifactVerifier({ ...options, commandTimeoutMs }),
        (error: unknown) => error instanceof ArtifactError && error.code === "artifact.input" && error.message.includes("between 1 and 60000"));
    }
  } else {
    throws(() => createNodeArtifactVerifier(options),
      (error: unknown) => error instanceof ArtifactError && error.code === "artifact.input" && error.message.includes("Linux x64"));
  }
});

test("malformed public options and requests fail with typed input errors before native IO", async () => {
  if (platform !== "linux" || arch !== "x64") {
    throws(() => createNodeArtifactVerifier(options),
      (error: unknown) => error instanceof ArtifactError && error.code === "artifact.input");
    return;
  }
  for (const invalid of [null, [], {}, { ...options, tools: null },
    { ...options, tools: { oras: null, cosign: options.tools.cosign } },
    { ...options, stagingRoot: null }]) {
    throws(() => createNodeArtifactVerifier(invalid as NodeArtifactOptions),
      (error: unknown) => error instanceof ArtifactError && error.code === "artifact.input");
  }
  const verifier = createNodeArtifactVerifier(options);
  for (const invalid of [null, [], {}, { signatureBundle: "not-bytes" },
    { signatureBundle: new Uint8Array(), trustedPublisher: null, expected: {} },
    { signatureBundle: new Uint8Array(), trustedPublisher: {}, expected: null }]) {
    await rejects(verifier.verify(invalid as unknown as ArtifactRequest),
      (error: unknown) => error instanceof ArtifactError && error.code === "artifact.input");
  }
});


test("non-string registry configuration refuses before native or staging I/O", async context => {
  if (platform !== "linux" || arch !== "x64") {
    throws(() => createNodeArtifactVerifier(options),
      (error: unknown) => error instanceof ArtifactError && error.code === "artifact.input");
    return;
  }
  const verifier = createNodeArtifactVerifier(options);
  let ioCalls = 0;
  const unexpectedIo = (): never => {
    ioCalls++;
    fail("Rejected registry configuration must not reach native or staging I/O");
  };
  const probes = [
    context.mock.method(fs, "lstat", unexpectedIo),
    context.mock.method(fs, "readFile", unexpectedIo),
    context.mock.method(fs, "mkdtemp", unexpectedIo),
    context.mock.method(childProcess, "execFile", unexpectedIo),
  ];
  context.after(() => {
    for (const probe of probes) probe.mock.restore();
    syncBuiltinESMExports();
  });
  syncBuiltinESMExports();
  const request: ArtifactRequest = {
    repository: "example.org/fixture", digest: `sha256:${"0".repeat(64)}`, transport: "https",
    signatureBundle: Uint8Array.of(1),
    trustedPublisher: { id: "fixture/publisher", publicKeyPem: "unused", keyDigest: `sha256:${"0".repeat(64)}` },
    expected: { target: "node/linux/x64", scope: "fixture/scope", contract: "fixture/contract", revision: 1, loader: "fixture-loader" },
  };
  for (const registryConfig of [null, false, 0, {}, [], "", "relative/registry.json"]) {
    await rejects(verifier.verify({ ...request, registryConfig } as unknown as ArtifactRequest),
      (error: unknown) => error instanceof ArtifactError && error.code === "artifact.input");
  }
  equal(ioCalls, 0);
});

test("oversized signature material is refused before allocating a snapshot", async context => {
  if (platform !== "linux" || arch !== "x64") {
    throws(() => createNodeArtifactVerifier(options),
      (error: unknown) => error instanceof ArtifactError && error.code === "artifact.input");
    return;
  }
  const signatureBundle = new Uint8Array(256 * 1024 + 1);
  context.mock.method(Uint8Array, "from", () => fail("Rejected bytes must not be copied"));
  const request: ArtifactRequest = {
    repository: "example.org/fixture", digest: `sha256:${"0".repeat(64)}`, transport: "https", signatureBundle,
    trustedPublisher: { id: "fixture/publisher", publicKeyPem: "unused", keyDigest: `sha256:${"0".repeat(64)}` },
    expected: { target: "node/linux/x64", scope: "fixture/scope", contract: "fixture/contract", revision: 1, loader: "fixture-loader" },
  };
  await rejects(createNodeArtifactVerifier(options).verify(request),
    (error: unknown) => error instanceof ArtifactError && error.code === "artifact.input");
});

test("the Wasm factory preserves the Linux transport boundary and rejects a Node target before IO", async () => {
  if (platform !== "linux" || arch !== "x64") {
    throws(() => createWasmArtifactVerifier(options),
      (error: unknown) => error instanceof ArtifactError && error.code === "artifact.input");
    return;
  }
  const verifier = createWasmArtifactVerifier(options);
  ok(Object.isFrozen(verifier));
  const request: ArtifactRequest = {
    repository: "example.org/fixture", digest: `sha256:${"0".repeat(64)}`, transport: "https",
    signatureBundle: Uint8Array.of(1),
    trustedPublisher: { id: "fixture/publisher", publicKeyPem: "unused", keyDigest: `sha256:${"0".repeat(64)}` },
    expected: { target: "node/linux/x64", scope: "fixture/scope", contract: "fixture/contract", revision: 1, loader: "fixture-loader" },
  };
  await rejects(verifier.verify(request),
    (error: unknown) => error instanceof ArtifactError && error.code === "artifact.input");
  await rejects(createNodeArtifactVerifier(options).verify({ ...request, expected: { ...request.expected, target: "wasm32/extism-v1" } }),
    (error: unknown) => error instanceof ArtifactError && error.code === "artifact.input");
});

test("unknown Wasm capture profiles refuse before filesystem or native effects", context => {
  const unexpected = (): never => fail("An unknown capture profile must fail before IO");
  const probes = [context.mock.method(fs, "lstat", unexpected), context.mock.method(childProcess, "execFile", unexpected)];
  context.after(() => { for (const probe of probes) probe.mock.restore(); syncBuiltinESMExports(); });
  syncBuiltinESMExports();
  for (const captureProfile of [null, "unknown", 1, {}, []]) {
    throws(() => createWasmArtifactVerifier({ ...options, captureProfile } as unknown as Parameters<typeof createWasmArtifactVerifier>[0]),
      (error: unknown) => error instanceof ArtifactError && error.code === "artifact.input" && error.message === "Unsupported Wasm capture profile");
  }
});
