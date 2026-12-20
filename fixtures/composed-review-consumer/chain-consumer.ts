import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { artifactPlannerPolicy, createArtifactPlanner, readReleaseManifest, type PlannerInput, type Release } from "@extension-foundation/artifact-planner";
import { ArtifactError, createNodeArtifactVerifier, type VerifiedNodeArtifact } from "@extension-foundation/node-artifact";
import { matchPointContributions } from "@extension-foundation/core";
import { titleRulePoint, headingPoint } from "./chain-contract.js";
import { composeTitleChain, refuseTitleCycle } from "./chain-composition.js";
import type { ReviewApi, ReviewCheck, ReviewAggregate, TitleRule } from "./chain-contract.js";

import type { ChainInputs } from "../../tests/fixtures/packaged-artifact/title-chain-inputs.js";
export type { ChainInputs } from "../../tests/fixtures/packaged-artifact/title-chain-inputs.js";
const record = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === "object";
interface ReviewPackage extends ReviewApi { readonly aggregate: (checks: readonly ReviewCheck[]) => ReviewAggregate }
interface HeadingPackage { readonly heading: (api: ReviewApi, rules: readonly TitleRule[]) => ReviewCheck }
const reviewPackage = (value: unknown): value is ReviewPackage => record(value) && typeof value.title === "function" && typeof value.aggregate === "function";
const headingPackage = (value: unknown): value is HeadingPackage => record(value) && typeof value.heading === "function";
const titleRule = (value: unknown): value is TitleRule => record(value) && typeof value.check === "function";

/** Same TEST Host, real verified packages and real planner; no execution or authority in installation facts. */
export async function observeTitleChain(input: ChainInputs) {
  assert.equal(input.artifacts.length, 3);
  assert.equal(new Set(input.artifacts.map(value => value.trustedPublisher.keyDigest)).size, 3);
  const verifier = createNodeArtifactVerifier({ tools: input.tools, stagingRoot: input.stagingRoot });
  const captured: { artifact: VerifiedNodeArtifact; release: Release; manifest: string }[] = [];
  for (const { signatureBytes, ...request } of input.artifacts) {
    const artifact = await verifier.verify({ ...request, signatureBundle: Uint8Array.from(signatureBytes) });
    const manifest = new TextDecoder("utf-8", { fatal: true }).decode(artifact.readAsset("data/release.json"));
    const release = readReleaseManifest(manifest, artifact.facts.digest);
    assert.equal(release.publisher, artifact.facts.publisher);
    assert.equal(release.target, artifact.facts.target);
    const metadata = new TextDecoder("utf-8", { fatal: true }).decode(artifact.readAsset("data/labels.json"));
    const declarations: unknown = JSON.parse(metadata);
    assert.ok(Array.isArray(declarations));
    if (declarations.length === 0) assert.equal(release.pointRequirements.length, 0);
    else {
      const admitted = matchPointContributions(declarations, [titleRulePoint, headingPoint]);
      if (!admitted.ok) throw new Error("chain-contribution-refused:" + admitted.reason);
      assert.deepEqual(admitted.selected.map(value => [value.id, value.extensionPoint.id, value.extensionPoint.revision, value.contract.id,
        value.contract.revision, value.operation, !value.required]), release.pointRequirements.map(value =>
        [value.contributionId, value.point, value.revision, value.dataContract, value.dataRevision, value.operation, value.optional]));
    }
    captured.push({ artifact, release, manifest });
  }
  const planner = await createArtifactPlanner(Uint8Array.from(await readFile(fileURLToPath(import.meta.resolve("@extension-foundation/artifact-planner/solver.wasm")))));
  const planning: PlannerInput = { policy: artifactPlannerPolicy, snapshot: "test/chain-snapshot", window: "test/chain-window", complete: true,
    plugins: ["test.review", "test.heading", "test.rule"], releases: captured.map(value => value.release),
    manifests: Object.fromEntries(captured.map(value => [value.release.digest, value.manifest])), scope: "example/publishing", target: captured[0]!.release.target,
    expectedRevision: "test/chain-1", hostRevision: "test/chain-1", roots: [{ id: "test.rule", range: "1.0.0" }], bundles: [],
    capabilities: [], peerBindings: {}, points: [], denied: [], changes: { add: ["test.review", "test.heading", "test.rule"], remove: [], replace: [] },
    limits: { bytes: 65536, candidates: 8, packages: 8, edges: 16, depth: 8, turns: 512, diagnostics: 16 } };
  const planned = planner.plan(planning);
  if (planned.status !== "planned") throw new Error("chain-plan-refused:" + planned.reason);
  assert.deepEqual(planned.entries.map(value => value.id).sort(), ["test.heading", "test.review", "test.rule"]);
  assert.deepEqual(planned.pointBindings.map(value => [value.consumer.id, value.provider?.id, value.status]).sort(),
    [["test.heading", "test.review", "bound"], ["test.rule", "test.heading", "bound"]]);
  const removed = planner.plan({ ...planning, releases: captured.filter(value => value.release.id !== "test.heading").map(value => value.release) });
  assert.equal(removed.status, "refused");
  if (removed.status !== "refused") throw new Error("chain-required-removal-not-refused");
  assert.equal(removed.reason, "unsatisfiable");
  // A requested permission grants nothing. Even a verified owner cannot transfer its authorization to its dependent.
  let allowedDigest = "";
  const evaluated = async <Value>(id: string, validate: (value: unknown) => value is Value) => {
    const selected = captured.find(value => value.release.id === id);
    assert.ok(selected);
    return (await selected.artifact.evaluate({ contract: id, revision: 1, loader: id + "-v1", validate,
      authorize: facts => facts.digest === allowedDigest })).value;
  };
  allowedDigest = captured.find(value => value.release.id === "test.review")!.artifact.facts.digest;
  await assert.rejects(evaluated("test.rule", titleRule), (error: unknown) => error instanceof ArtifactError && error.code === "artifact.denied");
  const api = await evaluated("test.review", reviewPackage);
  allowedDigest = captured.find(value => value.release.id === "test.heading")!.artifact.facts.digest;
  const heading = await evaluated("test.heading", headingPackage);
  allowedDigest = captured.find(value => value.release.id === "test.rule")!.artifact.facts.digest;
  const rule = await evaluated("test.rule", titleRule);
  const values = { api, rule, heading: heading.heading, aggregate: api.aggregate };
  const running = await composeTitleChain(values);
  assert.deepEqual(running.review("[BUG] (UI) Empty title"), []);
  assert.deepEqual(running.review("[BUG] Empty title"), ["BUG title needs a component"]);
  assert.deepEqual(running.review("Empty title"), []);
  const omitted = await composeTitleChain(values, false);
  assert.deepEqual(omitted.review("[BUG] Empty title"), []);
  assert.deepEqual(running.review("[BUG] Empty title"), ["BUG title needs a component"], "Recomposition preserves the already running sibling");
  const failed = await composeTitleChain({ ...values, rule: { check: () => { throw new Error("test-rule-failed"); } } });
  assert.throws(() => failed.review("[BUG] Empty title"), /test-rule-failed/u);
  const cycle = await refuseTitleCycle();
  return { profile: "test-node-three-publisher-chain", target: planning.target, entries: planned.entries, pointBindings: planned.pointBindings,
    requiredRemoval: removed.reason, cycle, noGrantTransfer: true, optionalRecomposition: true, failureNotGreen: true,
    runCompatibility: "unsupported-node-chain-wasm-title-rule", limits: "TEST trusted in-process Node only; no isolation or LMU claim" };
}
