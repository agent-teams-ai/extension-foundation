import assert from "node:assert/strict";
import { readFile, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { artifactPlannerPolicy, createArtifactPlanner, readReleaseManifest, type PlannerInput, type Release, type PlanResult, type LockEntry } from "@extension-foundation/artifact-planner";
import { createWasmArtifactVerifier, type VerifiedWasmArtifact } from "@extension-foundation/node-artifact";
import { matchPointContributions } from "@extension-foundation/core";
import { assemblyFor } from "@get-modular/assembly";
import { prepareRequired, prepareOptionalPresent, prepareOptionalAbsent, prepareHost, runInputs, hostInputs, assertProviderRemovalWiring, type ProviderRemovalMap, type DomainRuntime } from "./title-provider-removal-composition.js";
import type { CandidateDescription } from "live-module-updates";
import { titleRulePoint, chainPoints } from "../chain-contract.js";
import { captureProjectBasis } from "../project-selection.js";
import { createProjectPorts } from "../project-preparation.js";
import { createProjectAuthority, sameProjectCandidate } from "../project-authority.js";
import { createProjectTitleHost, readProjectCleanupReport } from "../project-host.js";
import type { TitleProviderRemovalInputs } from "../../../tests/fixtures/packaged-artifact/title-chain-inputs.js";
import { executeTitleRule } from "../../../tests/fixtures/packaged-artifact/title-test-runtime-adapter.js";
import { createTitleAuthoringRuntime } from "./title-authoring-driver.js";

const digest = (bytes: Uint8Array | string): `sha256:${string}` => `sha256:${createHash("sha256").update(bytes).digest("hex")}`;
const providerId = "test.provider-removal-provider";
type Planned = Extract<PlanResult, { readonly status: "planned" }>;
const coordinate = (entry: LockEntry) => JSON.stringify([entry.publisher, entry.id, entry.version, entry.target, entry.digest]);

/** Capture the actual selected closure and point row; generation labels have no routing meaning. */
export function captureProviderRemovalSelection(role: "required" | "optional", planned: Planned, inventory: readonly Release[]) {
  const entries = Object.freeze(planned.entries.map(entry => Object.freeze({ ...entry })));
  for (const entry of entries) assert.ok(inventory.some(release => coordinate(release) === coordinate(entry)), "provider-plan-unmapped-entry");
  assert.equal(planned.pointBindings.length, 1);
  const row = planned.pointBindings[0]; assert.ok(row !== undefined);
  const binding = Object.freeze({ ...row, consumer: Object.freeze({ ...row.consumer }),
    requirement: Object.freeze({ ...row.requirement, owner: Object.freeze({ ...row.requirement.owner }) }),
    ...(row.provider === undefined ? {} : { provider: Object.freeze({ ...row.provider }) }) });
  const consumer = inventory.find(release => release.id === "test.provider-removal-" + role);
  assert.ok(consumer !== undefined); assert.equal(coordinate(binding.consumer), coordinate(consumer));
  assert.ok(entries.some(entry => coordinate(entry) === coordinate(consumer)));
  assert.deepEqual(binding.requirement, consumer.pointRequirements[0]);
  assert.equal(consumer.pointRequirements.length, 1);
  if (binding.status === "bound") {
    assert.ok(binding.provider !== undefined && binding.provider.id === providerId);
    assert.ok(entries.some(entry => coordinate(entry) === coordinate(binding.provider!)), "provider-plan-unselected-binding");
    assert.equal(entries.length, 2, "provider-plan-unexpected-closure");
  } else {
    assert.equal(role, "optional"); assert.equal(binding.status, "absent"); assert.equal(binding.reason, "owner-absent");
    assert.equal(binding.provider, undefined); assert.equal(entries.length, 1, "provider-plan-unexpected-closure");
  }
  const basis = captureProjectBasis({ domainId: "TEST/provider-" + role, installationId: "TEST/provider-" + role,
    scope: "example/publishing", target: "wasm32/extism-v1" },
    { desiredRevision: digest(planned.canonical), configurationRevision: digest(planned.canonical) });
  const plan = Object.freeze({ canonical: planned.canonical, entries, binding });
  const closureId = digest(JSON.stringify([role, basis.basisId, plan]));
  return Object.freeze({ ...basis, role, plan,
    variant: role === "required" ? "required" as const : binding.status === "bound" ? "optional-present" as const : "optional-absent" as const,
    candidate: Object.freeze({ description: Object.freeze({ generationId: role + "/" + closureId, closureId,
      contract: Object.freeze({ id: "TEST/provider-removal", revision: "1" }), profile: "cooperative-operation-v1" as const }) }) });
}

/** Same signed provider disappears from two live consumer domains; no alternate builtin installation. */
export async function observeTitleProviderRemoval(input: TitleProviderRemovalInputs) {
  const runtime = await createTitleAuthoringRuntime(input);
  const verifier = createWasmArtifactVerifier({ tools: input.tools, stagingRoot: input.stagingRoot, captureProfile: "wasm-module-assets-v1" });
  const captured: { artifact: VerifiedWasmArtifact; manifest: string; release: Release; declarations: unknown }[] = [];
  for (const { signatureBytes, ...request } of input.artifacts) {
    const artifact = await verifier.verify({ ...request, signatureBundle: Uint8Array.from(signatureBytes) });
    const manifest = new TextDecoder("utf-8", { fatal: true }).decode(artifact.readAsset("data/release.json"));
    const release = readReleaseManifest(manifest, artifact.facts.digest);
    assert.equal(release.publisher, artifact.facts.publisher);
    assert.equal(release.id, "test.provider-removal-" + release.publisher.replace("publisher/provider-removal-", ""));
    const declarations: unknown = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(artifact.readAsset("data/contributions.json")));
    if (release.id === providerId) {
      assert.deepEqual(declarations, [], "Only the inert provider profile accepts the exact empty declaration array");
      assert.deepEqual(release.pointRequirements, []);
      assert.deepEqual(release.pointOffers, [chainPoints.title]);
    } else {
      // Core admits the entire consumer batch before any declaration is exposed.
      const admitted = matchPointContributions(declarations, [titleRulePoint]);
      assert.ok(admitted.ok && admitted.selected.length === 1 && admitted.omitted.length === 0);
      assert.equal(release.pointRequirements.length, 1);
      assert.deepEqual(release.pointOffers, []);
      const requirement = release.pointRequirements[0]; assert.ok(requirement !== undefined && requirement.owner.kind === "plugin");
      assert.deepEqual(requirement.owner, {kind:"plugin", id:providerId, publisher:"publisher/provider-removal-provider"});
      const declaration = admitted.selected[0]; assert.ok(declaration !== undefined);
      assert.deepEqual([declaration.schemaVersion, declaration.id, declaration.extensionPoint.id, declaration.extensionPoint.revision,
        declaration.operation, declaration.contract.id, declaration.contract.revision, !declaration.required],
        [2, requirement.contributionId, requirement.point, requirement.revision, requirement.operation, requirement.dataContract, requirement.dataRevision, requirement.optional]);
      assert.equal(requirement.optional, release.id === "test.provider-removal-optional");
    }
    captured.push({ artifact, manifest, release, declarations });
  }
  assert.equal(captured.length, 3);
  const planner = await createArtifactPlanner(Uint8Array.from(await readFile(import.meta.resolve("@extension-foundation/artifact-planner/solver.wasm").replace("file://", ""))));
  const plan = (role: "required" | "optional", enabled: boolean, prior?: PlannerInput["prior"]) => {
    // The Host removes disabled releases from its eligible inventory; signed bytes stay captured.
    const eligible = captured.filter(value => enabled || value.release.id !== providerId);
    const input: PlannerInput = { policy: artifactPlannerPolicy, snapshot: digest(JSON.stringify([enabled, captured.map(value => value.manifest)])),
      window: "TEST/provider-removal", complete: true, plugins: captured.map(value => value.release.id), releases: eligible.map(value => value.release),
      manifests: Object.fromEntries(captured.map(value => [value.release.digest, value.manifest])), scope: "example/publishing", target: "wasm32/extism-v1",
      expectedRevision: "1", hostRevision: "1", roots: [{ id: "test.provider-removal-" + role, range: "^1.0.0" }, ...(enabled ? [{ id: providerId, range: "^1.0.0" }] : [])],
      bundles: [], capabilities: [], peerBindings: {}, points: [], denied: [],
      ...(prior === undefined ? {} : { prior }),
      changes: { add: prior === undefined ? ["test.provider-removal-" + role, ...(enabled ? [providerId] : [])] : [],
        remove: enabled ? [] : [providerId], replace: [], rebind: enabled ? [] : ["test.provider-removal-" + role] },
      limits: { bytes: 65536, candidates: 8, packages: 8, edges: 16, depth: 8, turns: 512, diagnostics: 16 } };
    return planner.plan(input);
  };
  const requiredBefore = plan("required", true), optionalBefore = plan("optional", true);
  await writeFile(join(input.cleanupJournalRoot, "provider-initial-plans.json"), JSON.stringify({ requiredBefore, optionalBefore }), {flag:"wx",mode:0o600});
  assert.ok(requiredBefore.status === "planned", JSON.stringify(requiredBefore));
  assert.ok(optionalBefore.status === "planned", JSON.stringify(optionalBefore));
  const prior = (planned: typeof requiredBefore): NonNullable<PlannerInput["prior"]> => ({ policy: artifactPlannerPolicy,
    target:"wasm32/extism-v1",scope:"example/publishing",entries:planned.entries,pointBindings:planned.pointBindings,peerBindings:{} });
  const requiredAfter = plan("required", false, prior(requiredBefore)), optionalAfter = plan("optional", false, prior(optionalBefore));
  await writeFile(join(input.cleanupJournalRoot, "provider-removal-plans.json"), JSON.stringify({ requiredAfter, optionalAfter }), {flag:"wx",mode:0o600});
  assert.ok(requiredAfter.status === "refused" && requiredAfter.reason === "unsatisfiable", JSON.stringify(requiredAfter));
  assert.equal(optionalAfter.status, "planned", JSON.stringify(optionalAfter));
  if (optionalAfter.status !== "planned") throw new Error("optional-provider-removal-refused");
  assert.equal(optionalAfter.pointBindings[0]?.status, "absent");
  const provider = captured.find(value => value.release.id === providerId); assert.ok(provider !== undefined);
  const lock = (release: Release) => ({publisher:release.publisher,id:release.id,version:release.version,target:release.target,digest:release.digest});
  for (const [role, enabled, planned] of [["required",true,requiredBefore],["optional",true,optionalBefore],["optional",false,optionalAfter]] as const) {
    assert.ok(planned.status === "planned");
    const consumer = captured.find(value => value.release.id === "test.provider-removal-" + role); assert.ok(consumer !== undefined);
    assert.equal(planned.pointBindings.length, 1);
    const binding = planned.pointBindings[0]; assert.ok(binding !== undefined);
    const requirement = consumer.release.pointRequirements[0]; assert.ok(requirement !== undefined);
    assert.deepEqual(binding.consumer, lock(consumer.release));
    assert.deepEqual(binding.requirement, requirement);
    assert.equal(binding.status, enabled ? "bound" : "absent");
    assert.deepEqual(binding.provider, enabled ? lock(provider.release) : undefined);
    const matched = matchPointContributions(consumer.declarations, enabled ? [titleRulePoint] : []);
    assert.ok(matched.ok);
    const declaration = enabled ? matched.selected[0] : matched.omitted[0]; assert.ok(declaration !== undefined);
    assert.equal(matched.selected.length, enabled ? 1 : 0); assert.equal(matched.omitted.length, enabled ? 0 : 1);
    assert.deepEqual([declaration.id,declaration.extensionPoint.id,declaration.extensionPoint.revision,declaration.operation,declaration.contract.id,declaration.contract.revision],
      [requirement.contributionId,requirement.point,requirement.revision,requirement.operation,requirement.dataContract,requirement.dataRevision]);
    if (!enabled) {
      assert.ok(binding.status === "absent" && binding.reason === "owner-absent");
      assert.equal(matched.omitted[0]?.reason, "unknown-point");
      assert.equal(requirement.optional,true);
    }
  }
  let providerEnabled = true, reads = 0, nativeCalls = 0, starts = 0;
  const settings = Object.freeze({ neighbor: "kept", revision: "TEST/settings-1" });
  const api = assemblyFor<ProviderRemovalMap>();
  const neighborState = { settings, count: 0, constructions: 0, invoke: () => ++neighborState.count,
    recordConstruction: () => { neighborState.constructions++; } };
  const optionalDeclarations = captured.find(value => value.release.id.endsWith("optional"))?.declarations;
  const absentMetadata = matchPointContributions(optionalDeclarations, []);
  assert.ok(absentMetadata.ok && absentMetadata.selected.length === 0 && absentMetadata.omitted.length === 1);
  const inventory = captured.map(value => value.release);
  const requiredSelection = captureProviderRemovalSelection("required", requiredBefore, inventory);
  const optionalSelection = captureProviderRemovalSelection("optional", optionalBefore, inventory);
  const absentSelection = captureProviderRemovalSelection("optional", optionalAfter, inventory);
  assert.throws(() => captureProviderRemovalSelection("optional", { ...optionalAfter,
    pointBindings: optionalBefore.pointBindings }, inventory), /provider-plan-unselected-binding/u);
  assert.throws(() => captureProviderRemovalSelection("optional", { ...optionalAfter,
    entries: [...optionalAfter.entries, lock(provider.release)] }, inventory), /provider-plan-unexpected-closure/u);
  const requiredOwner = createProjectAuthority(requiredSelection), optionalOwner = createProjectAuthority(optionalSelection);
  const preparationRoutes: unknown[] = [];
  let preparations = 0;
  const ports = (role: "required" | "optional", authority: typeof requiredOwner) => createProjectPorts<
    typeof requiredSelection, readonly [string, AbortSignal], readonly string[]>(
    candidate => [requiredSelection, optionalSelection, absentSelection].find(selection => selection.role === role &&
      sameProjectCandidate(selection.candidate.description, candidate)), authority.isCurrent,
    selection => { assert.equal(selection.candidate.description.closureId, digest(JSON.stringify([role, selection.basisId, selection.plan]))); },
    selection => {
      preparations++;
      let closed = false;
      return { prepare: async () => {
        const prepared = await (selection.variant === "required" ? prepareRequired(api) :
          selection.variant === "optional-present" ? prepareOptionalPresent(api) : prepareOptionalAbsent(api));
        assert.ok(prepared.status === "prepared");
        assertProviderRemovalWiring(prepared.composition, selection.variant);
        const run = await prepared.prepared.run({ inputs: runInputs({
          allowed: () => !closed && authority.isActiveCandidate(selection.candidate.description) && (role !== "required" || providerEnabled),
          read: () => { reads++; },
          native: async (title, signal) => {
            assert.ok(providerEnabled && selection.plan.binding.status === "bound" && selection.plan.binding.provider !== undefined);
            const entry = selection.plan.binding.provider;
            const selectedProvider = captured.find(value => coordinate(value.release) === coordinate(entry));
            assert.ok(selectedProvider !== undefined);
            nativeCalls++;
            const bytes = selectedProvider.artifact.copyModule();
            const result = await executeTitleRule(runtime, { bytes, digest: digest(bytes) }, title, signal);
            if (result.status !== "returned") throw new Error("provider-native-refused");
            return result.result;
          },
        }) });
        assert.ok(run.status === "succeeded");
        preparationRoutes.push({ candidate: selection.candidate.description, plan: selection.plan, variant: selection.variant });
        return { invoke: async (_invocation, title, signal) => run.roots.consumer(title, signal) };
      // These GM products are passive borrowed ports: AssemblyOutcome has no
      // close API. LMU leases drain calls; executeTitleRule owns per-call native cleanup.
      }, close: async () => { closed = true; return { complete: true, settled: true, debts: [] }; } };
    });
  const requiredPorts = ports("required", requiredOwner), optionalPorts = ports("optional", optionalOwner);
  const requiredHost = createProjectTitleHost({ initial: requiredSelection, authority: requiredOwner.authority, ...requiredPorts });
  const optionalHost = createProjectTitleHost({ initial: optionalSelection, authority: optionalOwner.authority, ...optionalPorts });
  let requiredCloseStarted = false;
  try {
    const requiredRuntime = await requiredHost.start(); starts++;
    const optionalRuntime = await optionalHost.start(); starts++;
    const compatibilityRefusals: unknown[] = [];
    const baseline = optionalOwner.authority.read();
    const beforeRefusals = { preparations, reads, nativeCalls };
    const stale = optionalPorts.compatibility.check({ candidate: absentSelection.candidate.description, current: baseline });
    assert.deepEqual(stale, { status: "refused", reason: "stale-project-basis" });
    const foreignDomain = optionalPorts.compatibility.check({ candidate: optionalSelection.candidate.description,
      current: { ...baseline, domainId: "TEST/foreign-provider-domain" } });
    assert.deepEqual(foreignDomain, { status: "refused", reason: "project-domain-mismatch" });
    compatibilityRefusals.push({ kind: "stale-selected-basis", outcome: stale }, { kind: "foreign-domain", outcome: foreignDomain });
    const candidate = optionalSelection.candidate.description;
    const invalidCandidates: readonly (readonly [string, CandidateDescription])[] = [
      ["foreign-generation", { ...candidate, generationId: "TEST/provider-foreign" }],
      ["mismatched-closure", { ...candidate, generationId: "TEST/provider-closure", closureId: digest("foreign-closure") }],
      ["mismatched-contract", { ...candidate, generationId: "TEST/provider-contract", contract: { id: "TEST/foreign-contract", revision: "1" } }],
    ];
    for (const [kind, invalid] of invalidCandidates) {
      const started = optionalRuntime.startUpdate({ attemptId: "reject-provider-" + kind, candidate: invalid });
      assert.ok(started.status === "started");
      const rejected = await started.handle.completion;
      assert.deepEqual(rejected.planning, { status: "refused", reason: "unselected-project-candidate" });
      assert.deepEqual(rejected.preparation, { status: "not-started" });
      compatibilityRefusals.push({ kind, planning: rejected.planning, preparation: rejected.preparation });
    }
    assert.deepEqual({ preparations, reads, nativeCalls }, beforeRefusals);
    const domainPort = (runtime: typeof requiredRuntime): DomainRuntime => ({ invoke: async (title, signal) => {
      const result = await runtime.invoke(title, signal);
      return result.status === "returned" ? { status: "returned", value: result.value } : { status: "refused" };
    } });
    const preparedHost = await prepareHost(api); assert.ok(preparedHost.status === "prepared");
    assertProviderRemovalWiring(preparedHost.composition, "neighbor");
    const parentRun = await preparedHost.prepared.run({ inputs: hostInputs(neighborState, domainPort(requiredRuntime), domainPort(optionalRuntime)) });
    assert.ok(parentRun.status === "succeeded");
    const neighbor = parentRun.roots.neighbor;
    const parentRoots = parentRun.roots;
    assert.equal(neighborState.constructions, 1);
    assert.equal((await parentRoots.required.invoke("Empty title", new AbortController().signal)).status, "returned");
    assert.equal((await parentRoots.optional.invoke("Empty title", new AbortController().signal)).status, "returned");
    assert.equal(neighbor.invoke(), 1);
    providerEnabled = false; requiredOwner.setEnabled(false);
    requiredCloseStarted = true;
    const requiredRemovalCleanup = readProjectCleanupReport(await requiredHost.close());
    assert.ok(requiredRemovalCleanup.complete && requiredRemovalCleanup.settled && requiredRemovalCleanup.debts.length === 0);
    optionalOwner.setDesired(absentSelection);
    const before = { reads, nativeCalls };
    const blocked = await parentRoots.required.invoke("Empty title", new AbortController().signal)
      .then(result => result.status === "returned" ? "unexpected-return" : result.status, () => "refused");
    assert.notEqual(blocked, "unexpected-return");
    assert.deepEqual({ reads, nativeCalls }, before);
    const update = optionalRuntime.startUpdate({ attemptId: "remove-shared-provider", candidate: absentSelection.candidate.description });
    assert.equal(update.status, "started"); if (update.status !== "started") throw new Error("optional-update-not-started");
    const publication = await update.handle.firstPublication;
    assert.equal(publication.status, "committed");
    if (publication.status !== "committed") throw new Error("optional-publication-not-committed");
    assert.deepEqual(publication.receipt.request.candidate, absentSelection.candidate.description);
    assert.ok(optionalOwner.isActiveCandidate(absentSelection.candidate.description));
    assert.deepEqual(preparationRoutes.at(-1), { candidate: absentSelection.candidate.description, plan: absentSelection.plan, variant: "optional-absent" });
    const optionalResult = await parentRoots.optional.invoke("Empty title", new AbortController().signal);
    assert.equal(optionalResult.status, "returned");
    if (optionalResult.status === "returned") assert.deepEqual(optionalResult.value, ["optional-provider-absent"]);
    assert.equal(nativeCalls, before.nativeCalls); assert.equal(neighbor.invoke(), 2); assert.equal(neighbor.settings, settings); assert.equal(starts, 2); assert.equal(neighbor, parentRun.roots.neighbor); assert.equal(parentRun.roots, parentRoots); assert.equal(neighborState.constructions, 1);
    return { requiredAfter, optionalBinding: optionalAfter.pointBindings, reads, nativeCalls, starts, neighbor: neighborState.count, neighborConstructions: neighborState.constructions, sharedParentComposition: true, requiredRemovalCleanup, preparations, preparationRoutes, compatibilityRefusals, settings, optionalResult };
  } finally {
    for (const host of requiredCloseStarted ? [optionalHost] : [requiredHost, optionalHost]) {
      const report = readProjectCleanupReport(await host.close()); assert.equal(report.complete, true); assert.equal(report.settled, true); assert.deepEqual(report.debts, []);
    }
    assert.deepEqual(await readdir(input.scratchRoot), []); assert.deepEqual(await readdir(join(input.cleanupJournalRoot, "pending")), []);
  }
}
