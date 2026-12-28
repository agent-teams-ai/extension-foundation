import type { TitleAuthoringRequest, TitleAuthoringResult } from "../../fixtures/packaged-artifact/title-authoring-session.ts";
import type { VerifiedWasmArtifact } from "@extension-foundation/node-artifact";
import { createHash } from "node:crypto";
import { constants } from "node:fs";
import { lstat, open } from "node:fs/promises";
import { join, resolve } from "node:path";
import { createPointContribution, isContributionOperation, matchPointContributions, type OperationContract, type OwnerExtensionPoint } from "@extension-foundation/core";
import { titleLmuVersion } from "../../fixtures/packaged-artifact/title-kit-profile.ts";

/** Bounded, synthetic TEST facts for the existing authoring kit; no model or Host SDK. */
export const titleAuthoringProfile = "title-rule-authoring-test-v1";
export interface AuthoringPointFact {
  readonly id: string;
  readonly revision: number;
  readonly operation: "add";
  readonly dataContract: string;
  readonly dataRevision: number;
  readonly publisher: string;
  readonly ownerPluginId: string;
  readonly releaseDigest: string;
  readonly target: string;
  readonly purpose: "review-check" | "title-rule";
  readonly contractDigest: string;
}
export interface AuthoringSnapshot {
  readonly profile: typeof titleAuthoringProfile;
  readonly scope: string;
  readonly revision: string;
  readonly source: "selected-release";
  readonly complete: boolean;
  readonly points: readonly AuthoringPointFact[];
  readonly configuration: "existing-setting" | "new-rule-required";
}
export interface AuthoringReadRequest {
  readonly scope: string;
  readonly revision: string;
  readonly operation: "discover" | "describe";
  readonly point?: string;
}
export type AuthoringReason = "scope-denied" | "stale-snapshot" | "incomplete-snapshot" |
  "point-unavailable" | "revision-incompatible" | "target-incompatible" | "execution-unavailable" |
  "invalid-metadata" | "unknown-outcome" | "candidate-not-prepared" | "published-metadata-mismatch" |
  "candidate-bytes-changed" | "cleanup-unknown" | "operation-payload-mismatch" | "session-closed" |
  "execution-refused" | "update-refused" | "explanation-unavailable" | "invalid-source-encoding" | "invalid-metadata-encoding" | "preparation-invalidated";
const actions: Readonly<Record<AuthoringReason, string>> = {
  "scope-denied": "Request TEST access from the scope owner.",
  "stale-snapshot": "Inspect the original receipt; if preparation was invalidated, obtain a new TEST authoring session before using a fresh snapshot.",
  "invalid-source-encoding": "Save your source as valid UTF-8 and repeat the inert check.",
  "invalid-metadata-encoding": "Save your metadata as valid UTF-8 and repeat the inert check.",
  "preparation-invalidated": "Inspect the original operation receipt, close this authoring session and request a fresh TEST session. Never repeat an uncertain publication.",
  "incomplete-snapshot": "Obtain complete facts for this scope; absence is not established.",
  "point-unavailable": "Ask the point owner for an extension point; do not bypass the contract.",
  "revision-incompatible": "Adapt only your rule to the selected owner's exact contract revision.",
  "target-incompatible": "Choose one qualified target for the complete selected chain.",
  "execution-unavailable": "Wait for the qualified TEST runtime and its exact image identity.",
  "invalid-metadata": "Correct your declaration using the selected owner's contract constructor.",
  "unknown-outcome": "Inspect the original operation receipt; do not repeat the action.",
  "candidate-not-prepared": "Run check with your source and metadata before preview.",
  "published-metadata-mismatch": "Use the exact declared metadata of the signed candidate, then prepare it again.",
  "candidate-bytes-changed": "Prepare changed bytes as a new candidate in a fresh TEST session.",
  "cleanup-unknown": "Inspect the original cleanup obligation; do not repeat work or cleanup.",
  "operation-payload-mismatch": "Inspect the original receipt; use a new operation ID for a changed request.",
  "session-closed": "Open a new authorized TEST session and refresh its snapshot.",
  "execution-refused": "Inspect the runtime refusal; it is not a rule result.",
  "update-refused": "Inspect the original LMU attempt and refresh the current basis before another update.",
  "explanation-unavailable": "Ask the owning TEST tool for this reason's contract; no repair is inferred.",
};

/** Only allowlisted reasons and remediation leave this boundary; raw logs never enter it. */
export function explainAuthoringRefusal(reason: AuthoringReason, owner: "host" | "contract" | "runtime") {
  return Object.freeze({ status: "refused" as const, reason, owner, next: actions[reason] });
}

/** Read a bounded complete snapshot, without installing, importing or running candidate code. */
export function readAuthoringFacts(snapshot: AuthoringSnapshot, request: AuthoringReadRequest) {
  // Scope is checked before freshness or the contents, so a denied caller learns no facts.
  if (snapshot.scope !== request.scope) return explainAuthoringRefusal("scope-denied", "host");
  if (snapshot.revision !== request.revision) return explainAuthoringRefusal("stale-snapshot", "host");
  if (!snapshot.complete) return explainAuthoringRefusal("incomplete-snapshot", "host");
  const text = (value: string) => typeof value === "string" && value.length > 0 && value.length <= 128;
  const digest = (value: string) => /^sha256:[a-f0-9]{64}$/u.test(value);
  const revision = (value: number) => Number.isSafeInteger(value) && value > 0;
  if (snapshot.points.length > 64 || !text(snapshot.scope) || !digest(snapshot.revision) ||
      snapshot.points.some(point => !text(point.id) || !text(point.dataContract) || !text(point.publisher) ||
        !text(point.ownerPluginId) || !text(point.target) || !digest(point.releaseDigest) || !digest(point.contractDigest) ||
        !revision(point.revision) || !revision(point.dataRevision))) throw new Error("authoring.snapshot-budget");
  const selected = snapshot.points.filter(point => request.operation === "discover"
    ? point.purpose === "title-rule" : point.id === request.point);
  if (selected.length === 0) return explainAuthoringRefusal("point-unavailable", "contract");
  return Object.freeze({ status: "known" as const, profile: snapshot.profile, scope: snapshot.scope,
    revision: snapshot.revision, source: snapshot.source, complete: true as const,
    installation: "not-checked" as const,
    recommendation: snapshot.configuration === "existing-setting" ? "configure-existing-rule" as const : "author-own-rule" as const,
    points: Object.freeze(selected.map(point => Object.freeze({
      id: point.id, revision: point.revision, operation: point.operation,
      dataContract: point.dataContract, dataRevision: point.dataRevision,
      publisher: point.publisher, ownerPluginId: point.ownerPluginId, releaseDigest: point.releaseDigest, target: point.target,
      purpose: point.purpose, contractDigest: point.contractDigest,
    }))) });
}

/**
 * Preserve the distinction between a declaration preview and execution. The
 * caller supplies the trusted owner descriptors, never a candidate validator.
 * This finite adapter does not resolve versions, build a graph, or authorize work.
 */
export function previewAuthoringCandidate(snapshot: AuthoringSnapshot, request: {
  readonly scope: string; readonly revision: string; readonly point: string;
  readonly pointRevision: number; readonly contractRevision: number;
  readonly releaseDigest: string; readonly target: string; readonly artifactDigest: string;
}, metadata: unknown, owners: readonly OwnerExtensionPoint<unknown>[]) {
  const known = readAuthoringFacts(snapshot, { scope: request.scope, revision: request.revision,
    operation: "describe", point: request.point });
  if (known.status !== "known") return known;
  const point = known.points.find(value => value.revision === request.pointRevision &&
    value.dataRevision === request.contractRevision && value.releaseDigest === request.releaseDigest);
  if (point === undefined) return explainAuthoringRefusal("revision-incompatible", "contract");
  if (point.target !== request.target) return explainAuthoringRefusal("target-incompatible", "host");
  const admission = matchPointContributions(metadata, owners);
  if (!admission.ok) return Object.freeze({ ...explainAuthoringRefusal("invalid-metadata", "contract"),
    cause: admission.reason });
  const row = admission.selected[0];
  if (admission.selected.length !== 1 || admission.omitted.length !== 0 || row === undefined || row.required !== true || row.extensionPoint.id !== point.id ||
      row.extensionPoint.revision !== point.revision || row.contract.id !== point.dataContract ||
      row.contract.revision !== point.dataRevision || row.operation !== point.operation) {
    return explainAuthoringRefusal("invalid-metadata", "contract");
  }
  if (!/^sha256:[a-f0-9]{64}$/u.test(request.artifactDigest)) throw new Error("authoring.invalid-artifact-digest");
  return Object.freeze({ status: "previewed" as const, scope: known.scope, revision: known.revision,
    artifactDigest: request.artifactDigest, ownerRelease: point.releaseDigest, target: point.target,
    contributionId: row.id, point: Object.freeze({ id: point.id, revision: point.revision }),
    contract: Object.freeze({ id: point.dataContract, revision: point.dataRevision }), operation: row.operation,
    owner: Object.freeze({ publisher: point.publisher, pluginId: point.ownerPluginId, digest: point.releaseDigest }),
    metadata: "admitted" as const, execution: "not-checked" as const, installation: "not-applied" as const,
    next: "try-in-qualified-test" as const });
}

export const titleSupplementFiles = ["contract.tgz", "contract.mjs", "contract.d.ts", "snapshot.json", "starter.ts", "README.md"] as const;
export interface TitleExecutableBridgeFacts {
  readonly profile: "title-rule-test-coordinator-v1";
  readonly lmuVersion: string;
  readonly projectKitDigest: string;
  readonly imageId: string;
  readonly adapterDigest: string;
  readonly moduleDigest: string;
}
export function titleRuntimeDigest(facts: TitleExecutableBridgeFacts) {
  return "sha256:" + createHash("sha256").update(JSON.stringify([facts.profile, facts.lmuVersion, facts.projectKitDigest,
    facts.imageId, facts.adapterDigest, facts.moduleDigest])).digest("hex");
}
export interface TitleSupplementManifest {
  readonly profile: typeof titleAuthoringProfile;
  readonly parentKitDigest: string;
  readonly files: Readonly<Record<(typeof titleSupplementFiles)[number], string>>;
  readonly runtime?: TitleExecutableBridgeFacts;
}


const object = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);
const hash = (bytes: Uint8Array) => "sha256:" + createHash("sha256").update(bytes).digest("hex");
async function boundedFile(path: string) {
  const expected = await lstat(path);
  if (!expected.isFile() || expected.size > 65_536) throw new Error("authoring.file-budget");
  const file = await open(path, constants.O_RDONLY | (constants.O_NONBLOCK ?? 0) | (constants.O_NOFOLLOW ?? 0));
  try {
    const before = await file.stat();
    if (!before.isFile() || before.size > 65_536 || before.dev !== expected.dev || before.ino !== expected.ino) {
      throw new Error("authoring.file-budget");
    }
    const bytes = Buffer.alloc(65_537);
    const { bytesRead } = await file.read(bytes, 0, bytes.length, 0);
    const after = await file.stat();
    if (bytesRead > 65_536 || bytesRead !== before.size || after.size !== before.size ||
        after.dev !== before.dev || after.ino !== before.ino || after.mtimeMs !== before.mtimeMs || after.ctimeMs !== before.ctimeMs) {
      throw new Error("authoring.file-budget");
    }
    return bytes.subarray(0, bytesRead);
  } finally { await file.close(); }
}

function isSnapshot(value: unknown): value is AuthoringSnapshot {
  return object(value) && value.profile === titleAuthoringProfile && typeof value.scope === "string" &&
    typeof value.revision === "string" && value.source === "selected-release" && typeof value.complete === "boolean" &&
    (value.configuration === "existing-setting" || value.configuration === "new-rule-required") &&
    Array.isArray(value.points) && value.points.every((point: unknown) => object(point) &&
      typeof point.id === "string" && typeof point.revision === "number" && point.operation === "add" &&
      typeof point.dataContract === "string" && typeof point.dataRevision === "number" && typeof point.publisher === "string" &&
      typeof point.ownerPluginId === "string" && typeof point.releaseDigest === "string" && typeof point.target === "string" &&
      (point.purpose === "review-check" || point.purpose === "title-rule") && typeof point.contractDigest === "string");
}

/** The only executable input here is the hash-bound trusted contract module. */
function isOperationBinding(value: unknown): value is OperationContract<unknown> {
  return object(value) && typeof value.id === "string" && typeof value.revision === "number" &&
    isContributionOperation(value.operation) &&
    typeof value.validate === "function";
}
function isOwnerPoint(value: unknown): value is OwnerExtensionPoint<unknown> {
  return object(value) && typeof value.id === "string" && typeof value.revision === "number" &&
    Array.isArray(value.contracts) && value.contracts.every(isOperationBinding);
}
function isAuthorInput(value: unknown): value is { readonly id: string; readonly payload: unknown; readonly required?: boolean } {
  return object(value) && typeof value.id === "string" && Object.hasOwn(value, "payload") &&
    (!Object.hasOwn(value, "required") || typeof value.required === "boolean");
}
function isRuntimeFacts(value: unknown): value is TitleExecutableBridgeFacts {
  const sha = (entry: unknown) => typeof entry === "string" && /^sha256:[a-f0-9]{64}$/u.test(entry);
  return object(value) && value.profile === "title-rule-test-coordinator-v1" && typeof value.lmuVersion === "string" &&
    (value.lmuVersion === "0.4.0" || value.lmuVersion === titleLmuVersion) && sha(value.projectKitDigest) && sha(value.imageId) && sha(value.adapterDigest) && sha(value.moduleDigest);
}
function isTitleResult(value: unknown): value is TitleAuthoringResult {
  if (!object(value) || typeof value.status !== "string" || !["prepared", "previewed", "tried", "updated", "refused", "unknown"].includes(value.status) ||
      typeof value.scope !== "string" || typeof value.snapshotRevision !== "string" || typeof value.operationId !== "string") return false;
  const sha = (entry: unknown) => typeof entry === "string" && /^sha256:[a-f0-9]{64}$/u.test(entry);
  if (value.sourceDigest !== undefined && !sha(value.sourceDigest)) return false;
  if (value.artifactDigests !== undefined && (!Array.isArray(value.artifactDigests) ||
      value.artifactDigests.length > 64 || !value.artifactDigests.every(sha))) return false;
  if (value.status !== "refused" && value.status !== "unknown" && (value.sourceDigest === undefined || !Array.isArray(value.artifactDigests) ||
      value.artifactDigests.length < 1)) return false;
  if (value.reason !== undefined && (typeof value.reason !== "string" || !/^[a-z][a-z0-9-]{0,95}$/u.test(value.reason))) return false;
  if (value.facts === undefined) return value.status === "refused" || value.status === "unknown";
  const facts = value.facts;
  if (!object(facts)) return false;
  if (value.status !== "refused" && value.status !== "unknown" && facts.complete !== true) return false;
  if (value.status === "tried" && (facts.cleanup !== "complete" || !Array.isArray(facts.cases) || facts.cases.length !== 3)) return false;
  if (value.status === "previewed" && (facts.installation !== "not-applied" || facts.nativeExecution !== false)) return false;
  if (value.status === "updated" && (facts.publication !== "committed" || typeof facts.generationId !== "string")) return false;
  if (Array.isArray(facts.cases) && new Set(facts.cases.map((entry: unknown) => object(entry) ? entry.id : undefined)).size !== facts.cases.length) return false;
  return object(facts) && facts.profile === "TEST/title-authoring" && typeof facts.complete === "boolean" && typeof facts.fresh === "boolean" &&
    (facts.installation === undefined || facts.installation === "not-applied") &&
    (facts.nativeExecution === undefined || facts.nativeExecution === false) &&
    (facts.cleanup === undefined || facts.cleanup === "complete") &&
    (facts.publication === undefined || facts.publication === "committed" || facts.publication === "rejected" || facts.publication === "refused" || facts.publication === "unknown") &&
    (facts.generationId === undefined || typeof facts.generationId === "string" && /^[A-Za-z0-9/_.:-]{1,128}$/u.test(facts.generationId)) &&
    (facts.cases === undefined || Array.isArray(facts.cases) && facts.cases.length <= 3 && facts.cases.every((entry: unknown) => object(entry) &&
      (entry.id === "with-component" || entry.id === "missing-component" || entry.id === "ordinary") && (entry.outcome === "fits" || entry.outcome === "remark")));
}
function projectTitleResult(value: TitleAuthoringResult): TitleAuthoringResult {
  const facts = value.facts;
  return Object.freeze({ status: value.status, scope: value.scope, snapshotRevision: value.snapshotRevision, operationId: value.operationId,
    ...(value.sourceDigest === undefined ? {} : { sourceDigest: value.sourceDigest }),
    ...(value.artifactDigests === undefined ? {} : { artifactDigests: Object.freeze([...value.artifactDigests]) }),
    ...(value.reason === undefined ? {} : { reason: value.reason }),
    ...(facts === undefined ? {} : { facts: Object.freeze({ profile: facts.profile, complete: facts.complete, fresh: facts.fresh,
      ...(facts.installation === undefined ? {} : { installation: facts.installation }), ...(facts.nativeExecution === undefined ? {} : { nativeExecution: facts.nativeExecution }),
      ...(facts.cases === undefined ? {} : { cases: Object.freeze(facts.cases.map(entry => Object.freeze({ id: entry.id, outcome: entry.outcome }))) }),
      ...(facts.cleanup === undefined ? {} : { cleanup: facts.cleanup }), ...(facts.publication === undefined ? {} : { publication: facts.publication }),
      ...(facts.generationId === undefined ? {} : { generationId: facts.generationId }) }) }),
  });
}

/** Maintained TypeScript entry, bundled into the existing kit's generated CLI. */
export async function runTitleAuthoringAction(root: string, args: readonly string[],
  loadTrustedContract: () => Promise<unknown>, loadExecutableBridge?: () => Promise<unknown>, expectedRuntimeDigest?: string) {
  const action = args[0];
  if (!["discover", "describe", "create", "check", "preview", "try", "explain", "update"].includes(action ?? "")) throw new Error("authoring.usage");
  const flags = new Map<string, string>();
  for (let index = 1; index < args.length; index += 2) {
    const name = args[index]; const value = args[index + 1];
    if (name === undefined || value === undefined || !["--scope", "--revision", "--point", "--metadata", "--input", "--source", "--operation", "--reason"].includes(name) || flags.has(name)) {
      throw new Error("authoring.usage");
    }
    flags.set(name, value);
  }
  const scope = flags.get("--scope"); const revision = flags.get("--revision");
  if (scope === undefined || revision === undefined) throw new Error("authoring.usage");
  const directory = join(root, "title-authoring");
  const manifest: unknown = JSON.parse((await boundedFile(join(directory, "supplement.json"))).toString("utf8"));
  if (!object(manifest) || manifest.profile !== titleAuthoringProfile || !object(manifest.files) ||
      manifest.parentKitDigest !== hash(await boundedFile(join(root, "kit.json"))) ||
      Object.keys(manifest.files).sort().join(",") !== [...titleSupplementFiles].sort().join(",")) throw new Error("authoring.supplement-mismatch");
  const supplementFiles = manifest.files;
  for (const file of titleSupplementFiles) {
    if (hash(await boundedFile(join(directory, file))) !== manifest.files[file]) throw new Error("authoring.supplement-mismatch");
  }
  const snapshot: unknown = JSON.parse((await boundedFile(join(directory, "snapshot.json"))).toString("utf8"));
  if (!isSnapshot(snapshot) || snapshot.points.some(point => point.contractDigest !== supplementFiles["contract.tgz"])) {
    throw new Error("authoring.snapshot-invalid");
  }
  const requestedPoint = flags.get("--point");
  const facts = readAuthoringFacts(snapshot, { scope, revision, operation: action === "discover" ? "discover" : "describe",
    ...(requestedPoint === undefined ? { point: "test/title-rules" } : { point: requestedPoint }) });
  if (facts.status !== "known" || action === "discover") return facts;
  if (action === "describe") return { ...facts, contract: { file: "title-authoring/contract.d.ts", digest: manifest.files["contract.d.ts"] },
    guide: "title-authoring/README.md" };
  if (action === "explain") {
    const rawReason = flags.get("--reason");
    const coreReasons: Readonly<Record<string, AuthoringReason>> = {
      "unknown-required-point": "point-unavailable", "unsupported-required-point-revision": "revision-incompatible",
      "unsupported-required-revision": "revision-incompatible", "invalid-contribution-payload": "invalid-metadata",
      "invalid-contribution-carrier": "invalid-metadata", "unsupported-point-operation": "invalid-metadata",
      "unsupported-operation-contract": "invalid-metadata", "unknown-required-contract": "revision-incompatible",
    };
    const reason = rawReason === undefined ? undefined : coreReasons[rawReason] ?? rawReason;
    const known = (value: string): value is AuthoringReason => Object.hasOwn(actions, value);
    if (reason === undefined) throw new Error("authoring.usage");
    if (!known(reason)) return { ...explainAuthoringRefusal("explanation-unavailable", "host"), scope, revision };
    const owner = ["execution-unavailable", "execution-refused", "cleanup-unknown"].includes(reason) ? "runtime"
      : ["point-unavailable", "revision-incompatible", "invalid-metadata"].includes(reason) ? "contract" : "host";
    return { ...explainAuthoringRefusal(reason, owner),
      scope, revision, ...(rawReason === reason ? {} : { cause: rawReason }) };
  }
  if (action === "create" && facts.recommendation === "configure-existing-rule") return {
    status: "configuration-suggested", scope, revision, next: "Configure the existing rule; no plugin source was created.",
  };
  const contract = await loadTrustedContract();
  if (!object(contract) || !isOwnerPoint(contract.titleRulePoint) || !isOperationBinding(contract.titleRuleBinding)) {
    throw new Error("authoring.contract-shape");
  }
  const titleRulePoint = contract.titleRulePoint;
  const titleRuleBinding = contract.titleRuleBinding;
  if (!titleRulePoint.contracts.some(binding => binding.id === titleRuleBinding.id && binding.revision === titleRuleBinding.revision &&
      binding.operation === titleRuleBinding.operation)) throw new Error("authoring.contract-shape");
  const ownerFacts = facts.points.filter(point => point.id === titleRulePoint.id && point.revision === titleRulePoint.revision &&
    point.dataContract === titleRuleBinding.id && point.dataRevision === titleRuleBinding.revision && point.operation === titleRuleBinding.operation);
  if (ownerFacts.length !== 1) return explainAuthoringRefusal("revision-incompatible", "contract");
  const ownerFact = ownerFacts[0];
  if (ownerFact === undefined) throw new Error("authoring.contract-shape");
  const effectivePoint = { id: titleRulePoint.id, revision: titleRulePoint.revision, contracts: [titleRuleBinding] };
  if (action === "create") {
    const inputPath = flags.get("--input");
    if (inputPath === undefined) throw new Error("authoring.usage");
    const input: unknown = JSON.parse((await boundedFile(resolve(inputPath))).toString("utf8"));
    if (!isAuthorInput(input)) throw new Error("authoring.invalid-input");
    const metadata = [createPointContribution(titleRulePoint, titleRuleBinding, input)];
    const checked = matchPointContributions(metadata, [effectivePoint]);
    return checked.ok && checked.selected.length === 1 && checked.omitted.length === 0 && checked.selected[0]?.required === true ? { status: "created", scope, revision, metadata, metadataDigest: hash(Buffer.from(JSON.stringify(metadata))) }
      : { status: "refused", scope, revision, owner: "contract", reason: checked.ok ? "invalid-metadata" : checked.reason };
  }
  const metadataPath = flags.get("--metadata");
  if (metadataPath === undefined) throw new Error("authoring.usage");
  const bytes = await boundedFile(resolve(metadataPath));
  const metadata: unknown = JSON.parse(bytes.toString("utf8"));
  const admission = matchPointContributions(metadata, [effectivePoint]);
  const accepted = admission.ok && admission.selected.length === 1 && admission.omitted.length === 0 && admission.selected[0]?.required === true;
  const sourcePath = flags.get("--source");
  if (accepted && (action !== "check" || sourcePath !== undefined)) {
    const operationId = flags.get("--operation");
    if (sourcePath === undefined || operationId === undefined || !/^[A-Za-z0-9/_-]{1,96}$/u.test(operationId)) throw new Error("authoring.usage");
    if (!isRuntimeFacts(manifest.runtime) || loadExecutableBridge === undefined) return explainAuthoringRefusal("execution-unavailable", "runtime");
    if (expectedRuntimeDigest === undefined || titleRuntimeDigest(manifest.runtime) !== expectedRuntimeDigest) throw new Error("authoring.runtime-anchor-mismatch");
    if (ownerFact.target !== "wasm32/extism-v1") return explainAuthoringRefusal("target-incompatible", "host");
    if (hash(await boundedFile(join(directory, "test-coordinator.mjs"))) !== manifest.runtime.moduleDigest) throw new Error("authoring.supplement-mismatch");
    let executableBridge: unknown;
    try { executableBridge = await loadExecutableBridge(); }
    catch { return explainAuthoringRefusal("execution-unavailable", "runtime"); }
    if (!object(executableBridge) || typeof executableBridge.coordinateTitleAuthoring !== "function") throw new Error("authoring.bridge-shape");
    const request: TitleAuthoringRequest = { action: action === "check" ? "prepare" : action === "preview" ? "preview" : action === "try" ? "try" : "update",
      scope, snapshotRevision: revision, operationId, sourcePath, metadataPath };
    const unknownOutcome = () => Object.freeze({ status: "unknown" as const, scope, snapshotRevision: revision, operationId,
      reason: "unknown-outcome", next: actions["unknown-outcome"] });
    let result: unknown;
    try { result = await executableBridge.coordinateTitleAuthoring(request); }
    catch { return unknownOutcome(); }
    if (!isTitleResult(result) || result.scope !== scope || result.snapshotRevision !== revision || result.operationId !== operationId) return unknownOutcome();
    const projected = projectTitleResult(result);
    return projected.status === "unknown" || projected.facts?.publication === "unknown" ? Object.freeze({ ...projected, status: "unknown" as const,
      reason: "unknown-outcome", next: actions["unknown-outcome"] }) : projected;
  }
  return { status: accepted ? "metadata-checked" : "refused", scope, revision,
    metadataDigest: hash(bytes), execution: "not-checked", archive: "not-verified",
    ...(accepted ? {} : { owner: "contract", reason: admission.ok ? admission.selected.length === 0 && admission.omitted.length === 0 ? "title-rule-missing" : "invalid-metadata" : admission.reason,
      next: "Correct your declaration using the exact delivered contract." }) };
}


/**
 * Target-specific preview from the actual verifier's detached signed asset.
 * The caller retains artifact capture and runtime/effect admission ownership.
 * No module bytes are compiled or executed during this operation.
 */
export function previewVerifiedTitleArtifact(snapshot: AuthoringSnapshot, request: {
  readonly scope: string; readonly revision: string; readonly point: string;
  readonly pointRevision: number; readonly contractRevision: number; readonly releaseDigest: string;
}, captured: Pick<VerifiedWasmArtifact, "facts"> & { readonly readAsset: (path: string) => Uint8Array },
owners: readonly OwnerExtensionPoint<unknown>[]) {
  const readable = readAuthoringFacts(snapshot, { scope: request.scope, revision: request.revision,
    operation: "describe", point: request.point });
  if (readable.status !== "known") return readable;
  if (captured.facts.scope !== request.scope) return explainAuthoringRefusal("scope-denied", "host");
  if (!("captureProfile" in captured.facts) || captured.facts.captureProfile !== "wasm-module-assets-v1" ||
      captured.facts.target !== "wasm32/extism-v1") return explainAuthoringRefusal("target-incompatible", "host");
  let labels: Uint8Array;
  let metadata: unknown;
  try {
    labels = captured.readAsset("data/contributions.json");
    if (labels.length > 65_536) return explainAuthoringRefusal("invalid-metadata", "contract");
    metadata = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(labels));
  } catch {
    return explainAuthoringRefusal("invalid-metadata", "contract");
  }
  const result = previewAuthoringCandidate(snapshot, { ...request, target: captured.facts.target,
    artifactDigest: captured.facts.digest }, metadata, owners);
  return result.status === "previewed" ? Object.freeze({ ...result,
    metadataDigest: hash(labels), publisher: captured.facts.publisher,
    signatureProfile: captured.facts.signatureProfile, archive: "verified-capture" as const }) : result;
}
