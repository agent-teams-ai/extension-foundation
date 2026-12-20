import type { VerifiedWasmArtifact } from "@extension-foundation/node-artifact";
import { createHash } from "node:crypto";
import { lstat, readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { matchPointContributions, type OwnerExtensionPoint } from "@extension-foundation/core";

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
  "invalid-metadata" | "unknown-outcome";
const actions: Readonly<Record<AuthoringReason, string>> = {
  "scope-denied": "Request TEST access from the scope owner.",
  "stale-snapshot": "Read a fresh snapshot and repeat preview from its revision.",
  "incomplete-snapshot": "Obtain complete facts for this scope; absence is not established.",
  "point-unavailable": "Ask the point owner for an extension point; do not bypass the contract.",
  "revision-incompatible": "Adapt only your rule to the selected owner's exact contract revision.",
  "target-incompatible": "Choose one qualified target for the complete selected chain.",
  "execution-unavailable": "Wait for the qualified TEST runtime and its exact image identity.",
  "invalid-metadata": "Correct your declaration using the selected owner's contract constructor.",
  "unknown-outcome": "Inspect the original operation receipt; do not repeat the action.",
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
  if (admission.selected.length !== 1 || row === undefined || row.extensionPoint.id !== point.id ||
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
export interface TitleSupplementManifest {
  readonly profile: typeof titleAuthoringProfile;
  readonly parentKitDigest: string;
  readonly files: Readonly<Record<(typeof titleSupplementFiles)[number], string>>;
}


const object = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);
const hash = (bytes: Uint8Array) => "sha256:" + createHash("sha256").update(bytes).digest("hex");
async function boundedFile(path: string) {
  const info = await lstat(path);
  if (!info.isFile() || info.size > 65_536) throw new Error("authoring.file-budget");
  const bytes = await readFile(path);
  if (bytes.length > 65_536) throw new Error("authoring.file-budget");
  return bytes;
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
function isOwnerPoint(value: unknown): value is OwnerExtensionPoint<unknown> {
  return object(value) && typeof value.id === "string" && typeof value.revision === "number" &&
    Array.isArray(value.contracts) && value.contracts.every((binding: unknown) => object(binding) &&
      typeof binding.id === "string" && typeof binding.revision === "number" &&
      (binding.operation === "add" || binding.operation === "observe" || binding.operation === "decorate" || binding.operation === "replace") && typeof binding.validate === "function");
}

/** Maintained TypeScript entry, bundled into the existing kit's generated CLI. */
export async function runTitleAuthoringAction(root: string, args: readonly string[],
  loadTrustedContract: () => Promise<unknown>) {
  const action = args[0];
  if (!["discover", "describe", "check", "preview", "try", "update"].includes(action ?? "")) throw new Error("authoring.usage");
  const flags = new Map<string, string>();
  for (let index = 1; index < args.length; index += 2) {
    const name = args[index]; const value = args[index + 1];
    if (name === undefined || value === undefined || !["--scope", "--revision", "--point", "--metadata"].includes(name) || flags.has(name)) {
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
  if (action === "preview" || action === "try" || action === "update") return explainAuthoringRefusal("execution-unavailable", "runtime");
  const metadataPath = flags.get("--metadata");
  if (metadataPath === undefined) throw new Error("authoring.usage");
  const bytes = await boundedFile(resolve(metadataPath));
  const metadata: unknown = JSON.parse(bytes.toString("utf8"));
  // Only the delivered, hash-bound owner contract is imported, never candidate code.
  const contract = await loadTrustedContract();
  if (!object(contract) || !isOwnerPoint(contract.titleRulePoint)) throw new Error("authoring.contract-shape");
  const titleRulePoint = contract.titleRulePoint;
  const ownerFact = facts.points.find(point => point.id === titleRulePoint.id && point.revision === titleRulePoint.revision);
  if (ownerFact === undefined) return explainAuthoringRefusal("revision-incompatible", "contract");
  const admission = matchPointContributions(metadata, [titleRulePoint]);
  const accepted = admission.ok && admission.selected.length === 1;
  return { status: accepted ? "metadata-checked" : "refused", scope, revision,
    metadataDigest: hash(bytes), execution: "not-checked", archive: "not-verified",
    ...(accepted ? {} : { owner: "contract", reason: admission.ok ? "title-rule-missing" : admission.reason,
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
