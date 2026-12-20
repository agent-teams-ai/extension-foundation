import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { artifactPlannerPolicy, createArtifactPlanner, readReleaseManifest, type Release, type PlanResult, type PlannerInput } from "@extension-foundation/artifact-planner";
import { matchPointContributions } from "@extension-foundation/core";
import { createWasmArtifactVerifier, type ArtifactRequest, type NodeArtifactTools, type VerifiedWasmArtifact } from "@extension-foundation/node-artifact";
import type { CandidateDescription, CompatibilityPort, PreparationPort } from "live-module-updates";
import { titleRulePoint, headingPoint, chainPoints, titleRuleMetadata } from "./chain-contract.js";
import { composeWasmTitleChain } from "./chain-wasm-composition.js";
import { captureProjectCandidate, sameProjectCandidate } from "./project-authority.js";
import { captureProjectBasis } from "./project-selection.js";
import type { ProjectAuthoritySelection, ProjectBasis } from "./project-contracts.js";

const hash = (bytes: Uint8Array | string): `sha256:${string}` => `sha256:${createHash("sha256").update(bytes).digest("hex")}`;
const ids = ["test.review", "test.heading", "test.rule"] as const;
const publishers = ["publisher/review-test", "publisher/heading-test", "publisher/rule-test"] as const;
export const titleWasmBinding = Object.freeze({ target: "wasm32/extism-v1", scope: "example/publishing", contract: "test/title-rule",
  revision: 1, loader: "extism-title-rule-test-v1" });
interface CapturedTitle { readonly artifact: VerifiedWasmArtifact; readonly release: Release; readonly manifest: string; readonly declarations: readonly unknown[] }
export interface TitleChainSelection extends ProjectAuthoritySelection {
  readonly plan: Extract<PlanResult, { readonly status: "planned" }>;
  readonly selected: readonly CapturedTitle[];
  readonly external: boolean;
  readonly includeBuiltin: boolean;
  readonly message: string;
}
export interface TitleChainInput {
  readonly basis: ProjectBasis; readonly generationId: string; readonly tools: NodeArtifactTools; readonly stagingRoot: string;
  readonly artifacts: readonly ArtifactRequest[]; readonly currentBasis: () => string; readonly external?: boolean; readonly includeBuiltin?: boolean;
}

/** Authenticate inert release and schema2 metadata before the sole existing planner chooses a root. */
export async function selectWasmTitleChain(input: TitleChainInput): Promise<TitleChainSelection> {
  const current = input.currentBasis;
  const basis = captureProjectBasis(input.basis.installation, input.basis.configuration);
  if (basis.basisId !== input.basis.basisId) throw new Error("title-basis-identity-mismatch");
  if (basis.installation.target !== titleWasmBinding.target || basis.installation.scope !== titleWasmBinding.scope ||
      input.artifacts.length < 1 || input.artifacts.length > 3) throw new Error("unsupported-title-installation");
  const external = input.external ?? true;
  const includeBuiltin = input.includeBuiltin ?? true;
  if (!external && !includeBuiltin) throw new Error("title-empty-rule-composition");
  const checkCurrent = () => { if (current() !== basis.basisId) throw new Error("stale-title-basis"); };
  checkCurrent();
  const verifier = createWasmArtifactVerifier({ tools: input.tools, stagingRoot: input.stagingRoot, captureProfile: "wasm-module-assets-v1" });
  const requests = input.artifacts.map(request => Object.freeze({ ...request,
    signatureBundle: Uint8Array.from(request.signatureBundle), trustedPublisher: Object.freeze({ ...request.trustedPublisher }),
    expected: titleWasmBinding }));
  const captured: CapturedTitle[] = [];
  for (const request of requests) {
    const artifact = await verifier.verify({ ...request, expected: titleWasmBinding });
    checkCurrent();
    const manifestBytes = artifact.readAsset("data/release.json");
    const contributionBytes = artifact.readAsset("data/contributions.json");
    if (manifestBytes.byteLength > 65536 || contributionBytes.byteLength > 65536) throw new Error("title-metadata-limit");
    const manifest = new TextDecoder("utf-8", { fatal: true }).decode(manifestBytes);
    const release = readReleaseManifest(manifest, artifact.facts.digest);
    const index = ids.findIndex(id => id === release.id);
    if (index === -1 || release.publisher !== publishers[index] || release.publisher !== artifact.facts.publisher ||
        release.target !== artifact.facts.target || !/^1\.\d+\.\d+$/u.test(release.version) ||
        captured.some(value => value.release.id === release.id)) throw new Error("title-namespace-mismatch");
    const expectedOffers = index === 2 ? [] : [index === 0 ? chainPoints.review : chainPoints.title];
    if (JSON.stringify(release.pointOffers) !== JSON.stringify(expectedOffers) || JSON.stringify(release.requires) !== JSON.stringify(index === 0 ? [] : [{ id: ids[index - 1], range: "^1.0.0" }]) ||
        release.host.length !== 0 || release.peers.length !== 0 || release.optional.length !== 0 ||
        release.provides.length !== 0 || release.permissions.length !== 0) throw new Error("unsupported-title-release-profile");
    const declarations: unknown = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(contributionBytes));
    if (!Array.isArray(declarations)) throw new Error("title-invalid-contributions");
    if (index === 0 && (declarations.length !== 0 || release.pointRequirements.length !== 0)) throw new Error("title-invalid-base");
    captured.push(Object.freeze({ artifact, release, manifest, declarations }));
  }
  if (new Set(captured.map(value => value.artifact.facts.publisher)).size !== requests.length ||
      new Set(requests.map(value => value.trustedPublisher.keyDigest)).size !== requests.length) throw new Error("title-publisher-custody");

  const planner = await createArtifactPlanner(Uint8Array.from(await readFile(fileURLToPath(import.meta.resolve("@extension-foundation/artifact-planner/solver.wasm")))));
  const planning: PlannerInput = { policy: artifactPlannerPolicy, snapshot: hash(captured.map(value => value.manifest).sort().join("\n")), window: "test/wasm-chain", complete: true,
    plugins: ids, releases: captured.map(value => value.release), manifests: Object.fromEntries(captured.map(value => [value.release.digest, value.manifest])),
    scope: basis.installation.scope, target: basis.installation.target, expectedRevision: basis.basisId, hostRevision: basis.basisId,
    roots: [{ id: external ? "test.rule" : "test.heading", range: "^1.0.0" }], bundles: [], capabilities: [], peerBindings: {}, points: [], denied: [],
    changes: { add: ids, remove: [], replace: [] }, limits: { bytes: 65536, candidates: 8, packages: 8, edges: 16, depth: 8, turns: 512, diagnostics: 16 } };
  const plan = planner.plan(planning);
  if (plan.status !== "planned") throw new Error("title-plan-refused:" + plan.reason);
  const expected = external ? [...ids].sort() : ["test.heading", "test.review"];
  if (JSON.stringify(plan.entries.map(value => value.id).sort()) !== JSON.stringify(expected)) throw new Error("title-plan-oracle");
  const selected = plan.entries.map(entry => {
    const value = captured.find(value => value.release.id === entry.id && value.release.digest === entry.digest && value.release.publisher === entry.publisher);
    if (value === undefined) throw new Error("title-unmapped-plan");
    return value;
  });
  let message = "BUG title needs a component";
  for (const value of selected) {
    const index = ids.findIndex(id => id === value.release.id);
    if (index === 0) continue;
    const requirement = value.release.pointRequirements[0];
    if (value.release.pointRequirements.length !== 1 || requirement?.owner.kind !== "plugin" ||
        requirement.owner.id !== ids[index - 1] || requirement.owner.publisher !== publishers[index - 1]) throw new Error("title-owner-coordinate-mismatch");
    const selectedOwner = requirement.owner;
    const provider = selected.find(provider => provider.release.id === selectedOwner.id && provider.release.publisher === selectedOwner.publisher);
    if (provider === undefined) throw new Error("title-effective-owner-absent");
    // Only this selected, authenticated owner contributes this candidate's effective point.
    const points = index === 1 ? [headingPoint] as const : [titleRulePoint] as const;
    const matched = matchPointContributions(value.declarations, points);
    if (!matched.ok) throw new Error("title-contribution-refused:" + matched.reason);
    if (matched.selected.length !== 1 || matched.omitted.length !== 0) throw new Error("title-contribution-cardinality");
    const declaration = matched.selected[0]!;
    if (JSON.stringify([declaration.id, declaration.extensionPoint.id, declaration.extensionPoint.revision, declaration.contract.id,
      declaration.contract.revision, declaration.operation, !declaration.required]) !== JSON.stringify([requirement.contributionId,
      requirement.point, requirement.revision, requirement.dataContract, requirement.dataRevision, requirement.operation, requirement.optional])) {
      throw new Error("title-contribution-release-mismatch");
    }
    if (index === 2) {
      if (!titleRuleMetadata(declaration.payload)) throw new Error("title-invalid-rule-schema");
      message = declaration.payload.message;
    }
  }
  checkCurrent();
  return Object.freeze({ ...basis, plan, selected: Object.freeze(selected), external, includeBuiltin, message,
    candidate: Object.freeze({ description: Object.freeze({ generationId: input.generationId, closureId: hash(JSON.stringify([plan.canonical, includeBuiltin])),
      contract: Object.freeze({ id: "test/isolated-title-review", revision: "1" }), profile: "cooperative-operation-v1" }) }) });
}

export type ExecuteTitleArtifact = (artifact: VerifiedWasmArtifact, title: string, signal: AbortSignal) => Promise<"fits" | "remark">;
export interface TitleChainOwner {
  readonly isCurrent: (basis: string) => boolean;
  /** Live Host authority, never inferred from publisher trust, installation or parent grants. */
  readonly mayInvoke: (candidate: CandidateDescription, signal: AbortSignal) => boolean;
  /** Accepted LMU lease keeps its bytes across head/config replacement; only live execution permission can revoke it. */
  readonly executionRevision: () => string;
  readonly mayContinue: (candidate: CandidateDescription, signal: AbortSignal, acceptedRevision: string) => boolean;
}

/** Actual LMU preparation ports; per-call native executor settles resources before its result. */
export function createTitleChainPorts(resolve: (description: CandidateDescription) => TitleChainSelection | undefined,
  owner: TitleChainOwner, execute: ExecuteTitleArtifact,
  controls: { readonly afterGuest?: (candidate: CandidateDescription, index: number) => Promise<void>;
    readonly cleanupSettled?: (obligation: unknown) => Promise<boolean> } = {}) {
  const select = (description: CandidateDescription) => {
    const selection = resolve(description);
    if (selection === undefined || !sameProjectCandidate(selection.candidate.description, description)) throw new Error("unselected-title-candidate");
    return selection;
  };
  const compatibility: CompatibilityPort = { check: ({ candidate, current }) => {
    try {
      const selection = select(candidate);
      return selection.installation.domainId === current.domainId && owner.isCurrent(selection.basisId)
        ? { status: "compatible" } : { status: "refused", reason: "stale-title-basis" };
    } catch { return { status: "refused", reason: "unselected-title-candidate" }; }
  } };
  const preparation: PreparationPort<readonly [string, AbortSignal], readonly string[]> = { open: context => {
    const selection = select(context.request.candidate);
    const description = captureProjectCandidate(selection.candidate.description);
    if (context.domainId !== selection.installation.domainId || !owner.isCurrent(selection.basisId)) throw new Error("stale-title-preparation");
    let closed = false;
    let prepared = false;
    let nativeBlocked = false;
    let active = 0;
    let drained: (() => void) | undefined;
    const nativeDebts: { readonly code: string; readonly generationId: string; readonly cleanupObligation?: unknown }[] = [];
    let closeFlight: Promise<{ complete: boolean; settled: boolean; debts: readonly unknown[] }> | undefined;
    return {
      prepare: async () => {
        if (closed || prepared) throw new Error("title-preparation-not-reusable");
        prepared = true;
        // GM construction is passive. Native execution starts only through a leased LMU invocation.
        return { invoke: async (invocation, title, signal) => {
          const acceptedRevision = owner.executionRevision();
          let guestIndex = 0;
          const allowed = () => !closed && !nativeBlocked && !signal.aborted && invocation.generationId === description.generationId && owner.mayContinue(description, signal, acceptedRevision);
          if (!allowed() || !owner.mayInvoke(description, signal)) throw new Error("title-invocation-denied");
          active++;
          try {
            const run = (id: string) => async (value: string) => {
              if (!allowed()) throw new Error("title-invocation-denied");
              const artifact = selection.selected.find(value => value.release.id === id)?.artifact;
              if (artifact === undefined) throw new Error("title-required-artifact-absent");
              let result: "fits" | "remark";
              try { result = await execute(artifact, value, signal); }
              catch (cause) {
                if (cause !== null && typeof cause === "object" && "reason" in cause && cause.reason === "cleanup-unknown") {
                  nativeBlocked = true;
                  nativeDebts.push(Object.freeze({ code: "title.cleanup-unknown", generationId: description.generationId,
                    ...("cleanupObligation" in cause ? { cleanupObligation: cause.cleanupObligation } : {}) }));
                }
                throw cause;
              }
              await controls.afterGuest?.(description, guestIndex++);
              if (!allowed()) throw new Error("title-invocation-denied");
              if (result !== "fits" && result !== "remark") throw new Error("title-runtime-outcome");
              return result;
            };
            const graph = await composeWasmTitleChain({ review: run("test.review"), heading: run("test.heading"), third: run("test.rule"), message: selection.message }, selection.external, selection.includeBuiltin);
            const result = await graph.review(title);
            if (!allowed()) throw new Error("title-invocation-denied");
            return Object.freeze([...result]);
          } finally { active--; if (active === 0) drained?.(); }
        } };
      },
      close: () => {
        closed = true;
        if (closeFlight !== undefined) return closeFlight;
        const current = (async () => {
          if (active !== 0) await new Promise<void>(resolve => { drained = resolve; });
          const debts = [];
          for (const debt of nativeDebts) {
            let settled = false;
            if (debt.cleanupObligation !== undefined && controls.cleanupSettled !== undefined) {
              try { settled = await controls.cleanupSettled(debt.cleanupObligation) === true; }
              catch { /* Unknown journal state retains the original native debt. */ }
            }
            if (!settled) debts.push(debt);
          }
          return { complete: debts.length === 0, settled: true, debts: Object.freeze(debts) };
        })();
        closeFlight = current;
        // LMU retains the first incomplete report. Only an eligible explicit retry
        // calls this owner again; it may re-observe settlement, never perform cleanup.
        void current.then(report => { if (!report.complete) closeFlight = undefined; }, () => { closeFlight = undefined; });
        return current;
      },
    };
  } };
  return Object.freeze({ compatibility, preparation });
}
