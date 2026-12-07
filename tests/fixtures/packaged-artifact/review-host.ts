import assert from "node:assert/strict";
import { matchContributions, type OwnerContract } from "@extension-foundation/core";
import {
  ArtifactError, createNodeArtifactVerifier, type NodeArtifactTools, type VerifiedNodeArtifact,
} from "@extension-foundation/node-artifact";
import type { SignedInput } from "./consumer.js";
import type { ReviewPlugin, ReviewSettings } from "./review-contract.js";

export interface ReviewInputs {
  readonly tools: NodeArtifactTools;
  readonly stagingRoot: string;
  readonly base: SignedInput;
  readonly alternateBase: SignedInput;
  readonly baseWithRule: SignedInput;
  readonly extension: SignedInput;
  readonly incompatibleContract: SignedInput;
  readonly ambiguousMetadata: SignedInput;
  readonly multipleRules: SignedInput;
  readonly optionalRule: SignedInput;
  readonly invalidSettings: SignedInput;
  readonly unrelated: SignedInput;
}

const record = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

function settings(value: unknown): value is ReviewSettings {
  return record(value) && Object.keys(value).length === 1 && Object.hasOwn(value, "limit") && typeof value.limit === "number" &&
    Number.isSafeInteger(value.limit) && value.limit >= 1 && value.limit <= 200;
}

const plugin = (value: unknown): value is ReviewPlugin =>
  record(value) && typeof value.review === "function" && typeof value.publishFinding === "function";

function metadata(artifact: VerifiedNodeArtifact, identity: string) {
  // This private fixture uses the same compact round-trip restriction as the
  // existing OCI manifest profile. It is not a public metadata schema.
  const source = new TextDecoder("utf-8", { fatal: true }).decode(artifact.readAsset("data/labels.json"));
  const decoded: unknown = JSON.parse(source);
  if (JSON.stringify(decoded) !== source) throw new Error("ambiguous-fixture-metadata");
  assert.ok(record(decoded) && Object.keys(decoded).sort().join(",") === "contributions,pluginId,requiredDigest");
  assert.equal(decoded.pluginId, identity);
  assert.ok(decoded.requiredDigest === null || typeof decoded.requiredDigest === "string" &&
    /^sha256:[a-f0-9]{64}$/u.test(decoded.requiredDigest));
  return { requiredDigest: decoded.requiredDigest, contributions: decoded.contributions };
}

/** A disposable, trusted cooperative TEST Host. No durable installation, resolver or sandbox. */
export async function observeReview(input: ReviewInputs) {
  const verifier = createNodeArtifactVerifier({ tools: input.tools, stagingRoot: input.stagingRoot });
  const verify = ({ signatureBytes, ...request }: SignedInput) =>
    verifier.verify({ ...request, signatureBundle: Uint8Array.from(signatureBytes) });
  let evaluationRequests = 0;
  // The Host admits only the exact selected extension and unrelated control digests.
  // This is an immutable TEST selection, not a grant store or a product authorization policy.
  const evaluationAllowlist = new Set([input.extension.digest, input.unrelated.digest]);
  const evaluate = (artifact: VerifiedNodeArtifact) => artifact.evaluate({
    contract: "document/review-rule", revision: 1, loader: "document-review-v1",
    authorize: facts => {
      evaluationRequests++;
      return facts.digest === artifact.facts.digest && evaluationAllowlist.has(facts.digest);
    },
    validate: plugin,
  });
  const contracts: readonly OwnerContract<unknown>[] = [
    { id: "document/review-rule", revision: 1, validate: settings },
  ];

  // This fixture selects exactly one A and B. It checks a single owner-declared
  // exact requirement against verified identities; it does not resolve ranges or graphs.
  async function admit(baseRequest: SignedInput | undefined, request: SignedInput, formatAvailable: boolean, override?: unknown) {
    // Capture the Host's explicit configuration before the first asynchronous
    // verification boundary. The admitted settings cannot drift while verifying.
    let configured: ReviewSettings | undefined;
    if (override !== undefined) {
      if (!settings(override)) throw new Error("invalid-settings");
      configured = Object.freeze({ limit: override.limit });
    }
    if (baseRequest === undefined) throw new Error("dependency-missing");
    const base = await verify(baseRequest);
    const baseMetadata = metadata(base, "publisher/fixture/a");
    if (baseMetadata.requiredDigest !== null || !Array.isArray(baseMetadata.contributions) ||
      baseMetadata.contributions.length !== 0) throw new Error("unsupported-dependency-profile");
    const candidate = await verify(request);
    const declaration = metadata(candidate, "publisher/fixture/b");
    if (declaration.requiredDigest !== base.facts.digest) throw new Error("dependency-conflict");
    const selected = matchContributions(declaration.contributions, contracts);
    if (!selected.ok) throw new Error(selected.reason);
    // Exactly one required rule is supported by this fixture. Do not silently
    // truncate an otherwise compatible multi-contribution list to its first item.
    const rule = selected.selected[0];
    if (selected.selected.length !== 1 || selected.omitted.length !== 0 || rule === undefined ||
      rule.id !== "document/title-length" || !rule.required || !settings(rule.payload)) {
      throw new Error("unsupported-review-rule-profile");
    }
    const effective = configured ?? Object.freeze({ limit: rule.payload.limit });
    // The optional formatter is a Host-supplied capability, not a plugin contribution
    // and not an artifact dependency. Absence is explicit and never grants an effect.
    const format = formatAvailable ? (finding: string) => `[format] ${finding}` : undefined;
    const capabilityOmissions = formatAvailable ? [] : ["document/format"];
    const evaluated = await evaluate(candidate);
    return { value: evaluated.value, effective, omitted: selected.omitted, format, capabilityOmissions, digest: candidate.facts.digest };
  }

  const unrelated = await verify(input.unrelated);
  assert.equal(metadata(unrelated, "publisher/fixture/d").requiredDigest, null);
  const independent = await evaluate(unrelated);
  const unrelatedBefore = independent.value.review("123456789", { limit: 5 });
  assert.equal(unrelatedBefore, "unrelated control");
  const initialEvaluations = evaluationRequests;
  const refusal = (code: string) => (error: unknown) => error instanceof ArtifactError && error.code === code;
  await assert.rejects(admit(input.base, { ...input.extension, signatureBytes: input.base.signatureBytes }, false),
    refusal("artifact.signature"));
  await assert.rejects(admit(input.base, { ...input.extension, digest: `sha256:${"0".repeat(64)}` }, false),
    refusal("artifact.transport"));
  await assert.rejects(admit(input.base, { ...input.extension,
    expected: { ...input.extension.expected, revision: 2 } }, false), refusal("artifact.identity"));
  await assert.rejects(admit(input.base, input.incompatibleContract, false), /unsupported-required-revision/u);
  await assert.rejects(admit(input.base, input.ambiguousMetadata, false), /ambiguous-fixture-metadata/u);
  await assert.rejects(admit(input.base, input.multipleRules, false), /unsupported-review-rule-profile/u);
  await assert.rejects(admit(input.base, input.optionalRule, false), /unsupported-review-rule-profile/u);
  await assert.rejects(admit(undefined, input.extension, false), /dependency-missing/u);
  await assert.rejects(admit(input.alternateBase, input.extension, false), /dependency-conflict/u);
  await assert.rejects(admit(input.baseWithRule, input.extension, false), /unsupported-dependency-profile/u);
  await assert.rejects(admit(input.base, input.invalidSettings, false), /invalid-contribution-payload/u);
  await assert.rejects(admit(input.base, input.extension, false, { limit: 0 }), /invalid-settings/u);
  assert.equal(evaluationRequests, initialEvaluations, "Refusing preflight must not request candidate evaluation");

  const admitted = await admit(input.base, input.extension, false);
  assert.deepEqual(admitted.effective, { limit: 80 });
  assert.equal(admitted.value.review("123456789", admitted.effective), null);
  assert.equal(admitted.format, undefined);
  assert.deepEqual(admitted.capabilityOmissions, ["document/format"]);
  assert.deepEqual(admitted.omitted, []);
  const override = { limit: 5 };
  const pending = admit(input.base, input.extension, false, override);
  override.limit = 100;
  const configured = await pending;
  assert.deepEqual(configured.effective, { limit: 5 });
  assert.ok(Object.isFrozen(configured.effective));
  const finding = configured.value.review("123456789", configured.effective);
  assert.equal(finding, "Title length 9 exceeds 5");
  assert.equal(configured.value.review("abc", configured.effective), null);
  const formatted = await admit(input.base, input.extension, true, { limit: 5 });
  assert.equal(typeof formatted.format, "function");
  assert.deepEqual(formatted.capabilityOmissions, []);
  assert.deepEqual(formatted.omitted, []);
  assert.equal(formatted.value.review("123456789", formatted.effective, formatted.format),
    "[format] Title length 9 exceeds 5");

  // Receiver owns current effect authority. A's grant must not transfer to B.
  // This tiny in-memory TEST receiver is not a production permission store or generation engine.
  const effectiveGrants = new Set(["publisher/fixture/a"]);
  let generation = 1;
  const admittedGeneration = generation;
  const writes: string[] = [];
  const receive = (text: string) => {
    if (!effectiveGrants.has("publisher/fixture/b") || generation !== admittedGeneration ||
      configured.digest !== input.extension.digest) return false;
    writes.push(text);
    return true;
  };
  assert.ok(effectiveGrants.has("publisher/fixture/a"));
  assert.equal(configured.value.publishFinding(finding, receive), false, "A's grant cannot authorize B");
  assert.deepEqual(writes, []);
  effectiveGrants.add("publisher/fixture/b");
  assert.equal(configured.value.publishFinding(finding, receive), true);
  assert.deepEqual(writes, [finding]);
  effectiveGrants.delete("publisher/fixture/b");
  assert.equal(configured.value.publishFinding(finding, receive), false);
  effectiveGrants.add("publisher/fixture/b");
  generation++;
  assert.equal(configured.value.publishFinding(finding, receive), false);
  assert.deepEqual(writes, [finding]);
  assert.equal(independent.value.review("123456789", { limit: 5 }), unrelatedBefore);
  assert.equal(evaluationRequests - initialEvaluations, 3);
  return { finding, omitted: admitted.omitted, capabilityOmissions: admitted.capabilityOmissions,
    writes, preflightRefusals: 12, receiverRefusals: 3,
    unrelatedUnchanged: true, selected: { base: input.base.digest, extension: configured.digest } };
}
