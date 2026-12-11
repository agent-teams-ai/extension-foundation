import assert from "node:assert/strict";
import { readdir } from "node:fs/promises";
import {
  ArtifactError, createNodeArtifactVerifier,
  type ArtifactBinding, type ArtifactRequest, type NodeArtifactTools, type VerifiedArtifactFacts,
} from "@extension-foundation/node-artifact";

export interface SignedRemoteInput extends Omit<ArtifactRequest, "signatureBundle"> {
  readonly signatureBytes: readonly number[];
}
export interface PublicationInputs {
  readonly tools: NodeArtifactTools;
  readonly stagingRoot: string;
  readonly good: SignedRemoteInput;
}
export interface RemoteFixtureInputs extends PublicationInputs {
  readonly wrongCredentials: string;
  readonly missingCredentials: string;
  readonly wrongSignature: SignedRemoteInput;
}
export interface PublicationResult { readonly title: string; readonly slug: string }
export interface PublicationReceiver {
  readonly facts: VerifiedArtifactFacts;
  readonly publish: (title: unknown) => PublicationResult;
}
interface Publication { readonly publish: (title: string) => unknown }

const record = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const publication = (value: unknown): value is Publication => record(value) && typeof value.publish === "function";
const request = ({ signatureBytes, ...input }: SignedRemoteInput): ArtifactRequest =>
  ({ ...input, signatureBundle: Uint8Array.from(signatureBytes) });

/** Consumer-owned TEST receiver. The retained plugin function never crosses IPC. */
export async function createPublicationReceiver(
  input: PublicationInputs, currentAuthority: () => boolean,
): Promise<PublicationReceiver> {
  const verifier = createNodeArtifactVerifier({ tools: input.tools, stagingRoot: input.stagingRoot });
  const verified = await verifier.verify(request(input.good));
  const authorized = (): boolean => {
    try { return currentAuthority(); } catch { return false; }
  };
  const binding: ArtifactBinding<Publication> = {
    contract: "document/export", revision: 3, loader: "document-export-v3",
    authorize: facts => facts.scope === "example/publishing" && authorized(),
    validate: publication,
  };
  const evaluated = await verified.evaluate(binding);
  return Object.freeze({
    facts: verified.facts,
    publish: (title: unknown): PublicationResult => {
      assert.ok(typeof title === "string" && title.length <= 200 && title.trim().length > 0,
        "Publication title must be a non-empty bounded string");
      if (!authorized()) throw new Error("Current publication authority is denied");
      // No await or external callback separates this receiver fence from effect.
      const result = evaluated.value.publish(title);
      assert.ok(record(result) && typeof result.title === "string" && typeof result.slug === "string");
      return Object.freeze({ title: result.title, slug: result.slug });
    },
  });
}

/** Installed public API, real remote verification, current admission and effect. */
export async function observeRemote(input: RemoteFixtureInputs) {
  const witness = { evaluations: 0, effects: 0 };
  Object.assign(globalThis, { efArtifactWitness: witness });
  const verifier = createNodeArtifactVerifier({ tools: input.tools, stagingRoot: input.stagingRoot });
  const failures: { name: string; code: string }[] = [];
  for (const [name, candidate, code] of [
    ["missing-credentials", { ...input.good, registryConfig: input.missingCredentials }, "artifact.transport"],
    ["wrong-credentials", { ...input.good, registryConfig: input.wrongCredentials }, "artifact.transport"],
    ["wrong-signature", input.wrongSignature, "artifact.signature"],
  ] as const) {
    await assert.rejects(verifier.verify(request(candidate)), (error: unknown) => {
      if (!(error instanceof ArtifactError) || error.code !== code) return false;
      failures.push({ name, code: error.code });
      return true;
    }, name);
    assert.deepEqual(witness, { evaluations: 0, effects: 0 });
    assert.deepEqual(await readdir(input.stagingRoot), []);
  }
  let granted = false;
  let authorityCalls = 0;
  const currentAuthority = (): boolean => { authorityCalls++; return granted; };
  await assert.rejects(createPublicationReceiver(input, currentAuthority),
    (error: unknown) => error instanceof ArtifactError && error.code === "artifact.denied");
  assert.deepEqual(witness, { evaluations: 0, effects: 0 }, "Denied admission cannot evaluate trusted code");
  granted = true;
  const receiver = await createPublicationReceiver(input, currentAuthority);
  assert.equal(receiver.facts.digest, input.good.digest);
  assert.equal(receiver.facts.publisherKeyDigest, input.good.trustedPublisher.keyDigest);
  assert.equal(receiver.facts.signatureProfile, "cosign-direct-key");
  assert.equal(receiver.facts.executableProfile, "self-contained-esm-v1");
  assert.deepEqual(witness, { evaluations: 1, effects: 0 });
  assert.throws(() => receiver.publish({ title: "not a receiver argument" }));
  assert.deepEqual(witness, { evaluations: 1, effects: 0 });
  const result = receiver.publish("Remote Registry");
  assert.deepEqual(result, { title: "Remote Registry", slug: "remote-registry" });
  granted = false;
  assert.throws(() => receiver.publish("After Revocation"), (error: unknown) =>
    error instanceof Error && error.message === "Current publication authority is denied");
  assert.deepEqual(witness, { evaluations: 1, effects: 1 }, "Revocation must fence the retained evaluated function");
  assert.equal(authorityCalls, 4);
  assert.deepEqual(await readdir(input.stagingRoot), []);
  return {
    result, failures, facts: receiver.facts, authorityCalls,
    admissionRefusalEvaluations: 0, admissionRefusalEffects: 0,
    totalEvaluations: witness.evaluations, totalEffects: witness.effects, receiverRevocationRefused: true,
    resolved: import.meta.resolve("@extension-foundation/node-artifact"),
  };
}

/** Separate child proves an untrusted transport fails before evaluation. */
export async function observeRemoteTransportRefusal(input: PublicationInputs) {
  const witness = { evaluations: 0, effects: 0 };
  Object.assign(globalThis, { efArtifactWitness: witness });
  const verifier = createNodeArtifactVerifier({ tools: input.tools, stagingRoot: input.stagingRoot });
  await assert.rejects(verifier.verify(request(input.good)), (error: unknown) =>
    error instanceof ArtifactError && error.code === "artifact.transport");
  assert.deepEqual(witness, { evaluations: 0, effects: 0 });
  assert.deepEqual(await readdir(input.stagingRoot), []);
  return witness;
}
