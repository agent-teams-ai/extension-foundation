import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { parse } from "yaml";

const CONFORMANCE_VERSION =
  /^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)(?:-(?:(?:0|[1-9]\d*|\d*[A-Za-z-][0-9A-Za-z-]*)(?:\.(?:0|[1-9]\d*|\d*[A-Za-z-][0-9A-Za-z-]*))*))?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$(?![\s\S])/;
const repositoryRoot = fileURLToPath(new URL("../../", import.meta.url));
const dossier = resolve(repositoryRoot, "docs/qualification/universal-module-extension-system");
const decisions = resolve(repositoryRoot, "docs/decisions");
const openDecisions = resolve(repositoryRoot, "docs/open-decisions");

interface RequirementDefinition {
  readonly id: string;
  readonly kind: "decision" | "evidence";
  readonly detail: string;
  readonly currentStatus?: string;
}

type GateRequirement = Readonly<
  | { decision: string; requiredStatus: string }
  | { evidence: string; requiredStatus: string }
  | { gate: string; requiredStatus: string }
>;

interface DecisionLedger {
  readonly schemaVersion: number;
  readonly sourceRepository: string;
  readonly sourceRevision: string;
  readonly sourcePurpose: string;
  readonly retiredIdentifiers: readonly { readonly id: string; readonly detail?: string }[];
  readonly externalDecisionGates: readonly {
    readonly id: string;
    readonly status: string;
    readonly detail: string;
    readonly approvalTrackedBy: string;
  }[];
  readonly requirementDefinitions: readonly RequirementDefinition[];
  readonly implementationGates: readonly {
    readonly id: string;
    readonly appliesTo: readonly string[];
    readonly mode: "all" | "exactly-one-path";
    readonly allOf?: readonly GateRequirement[];
    readonly paths?: readonly { readonly id: string; readonly allOf: readonly GateRequirement[] }[];
  }[];
  readonly entries: readonly {
    readonly id: string;
    readonly status: string;
    readonly authority: string;
    readonly detail: string;
    readonly approvalRequired: boolean;
  }[];
}

interface OssEvidence {
  readonly kind: "git-commit" | "npm-release" | "artifact-digest";
  readonly repository?: string;
  readonly revision?: string;
  readonly url?: string;
  readonly package?: string;
  readonly version?: string;
  readonly integrity?: string;
  readonly locked?: boolean;
  readonly command?: string;
  readonly digest?: string;
}

interface OssCandidate {
  readonly id: string;
  readonly versionOrRevision: string;
  readonly evidenceStatus: "pinned" | "orientation" | "qualified-experiment";
  readonly evidence?: readonly OssEvidence[];
}

const OSS_EVIDENCE_STATUSES = [
  "pinned",
  "orientation",
  "qualified-experiment",
] as const satisfies readonly OssCandidate["evidenceStatus"][];
const OSS_EVIDENCE_KINDS = [
  "git-commit",
  "npm-release",
  "artifact-digest",
] as const satisfies readonly OssEvidence["kind"][];
const EXPECTED_NIGHTLY_STATUS_IDS = [
  "ADR-0011",
  "ADR-0012",
  "ADR-0013",
  "ADR-0014",
  "ADR-0015",
  "OD-002",
  "OD-003",
  "UMEQ-009",
  "UMEQ-010",
  "UMEQ-011",
  "UMEQ-012",
  "UMEQ-013",
  "UMEQ-014",
  "UMEQ-015",
  "UMEQ-016",
  "UMEQ-017",
  "UMEQ-018",
] as const;

interface DecisionProjection {
  readonly id: string;
  readonly status: string;
}

interface MarkdownDocument {
  readonly path: string;
  readonly body: string;
  readonly metadata: Readonly<Record<string, unknown>>;
}

function markdownAnchor(title: string): string {
  return title
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-");
}

function parseMarkdown(path: string, body: string): MarkdownDocument {
  const frontmatter = body.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
  assert.ok(frontmatter, `${path} must have YAML frontmatter`);
  const metadata = parse(frontmatter[1]!) as unknown;
  assert.ok(typeof metadata === "object" && metadata !== null && !Array.isArray(metadata));
  return { path, body, metadata: metadata as Readonly<Record<string, unknown>> };
}

async function readMarkdown(path: string): Promise<MarkdownDocument> {
  return parseMarkdown(path, await readFile(path, "utf8"));
}

async function findDocumentById(directory: string, id: string): Promise<MarkdownDocument> {
  const names = (await readdir(directory)).filter((name) => name.endsWith(".md"));
  const matches: MarkdownDocument[] = [];
  for (const name of names) {
    const document = await readMarkdown(resolve(directory, name));
    if (document.metadata.id === id) {
      matches.push(document);
    }
  }
  assert.equal(matches.length, 1, `${id} must resolve to exactly one document`);
  return matches[0]!;
}

function section(markdown: string, heading: RegExp): string {
  const headings = [...markdown.matchAll(/^(#{1,6})\s+(.+?)\r?$/gm)];
  const startIndex = headings.findIndex((match) => heading.test(match[2]!));
  assert.notEqual(startIndex, -1, `missing section ${heading}`);
  const start = headings[startIndex]!;
  const level = start[1]!.length;
  const next = headings.slice(startIndex + 1).find((match) => match[1]!.length <= level);
  return markdown.slice(start.index! + start[0].length, next?.index ?? markdown.length);
}

function canonicalNpmTarball(packageName: string, version: string): string | null {
  const match = packageName.match(/^(?:@([a-z0-9][a-z0-9._-]*)\/)?([a-z0-9][a-z0-9._-]*)$/);
  if (!match) {
    return null;
  }
  const leaf = match[2]!;
  return `https://registry.npmjs.org/${packageName}/-/${leaf}-${version}.tgz`;
}

function validateOssCandidates(candidates: readonly OssCandidate[]): readonly string[] {
  const errors: string[] = [];
  for (const candidate of candidates) {
    if (!(OSS_EVIDENCE_STATUSES as readonly unknown[]).includes(candidate.evidenceStatus)) {
      errors.push(`${candidate.id}: unknown evidenceStatus ${String(candidate.evidenceStatus)}`);
      continue;
    }
    if (candidate.evidenceStatus === "pinned" && (candidate.evidence?.length ?? 0) === 0) {
      errors.push(`${candidate.id}: pinned status requires executable immutable evidence`);
    }
    for (const evidence of candidate.evidence ?? []) {
      if (!(OSS_EVIDENCE_KINDS as readonly unknown[]).includes(evidence.kind)) {
        errors.push(`${candidate.id}: unknown evidence kind ${String(evidence.kind)}`);
        continue;
      }
      if (evidence.kind !== "npm-release") {
        continue;
      }
      const expected =
        evidence.package && evidence.version
          ? canonicalNpmTarball(evidence.package, evidence.version)
          : null;
      if (!expected || evidence.url !== expected) {
        errors.push(`${candidate.id}: npm evidence must use the canonical registry tarball URL`);
      }
      if (candidate.evidenceStatus !== "orientation" && evidence.locked !== true) {
        errors.push(`${candidate.id}: immutable npm evidence must be lock-backed`);
      }
    }
  }
  return errors;
}

function validateDecisionProjections(
  projections: readonly DecisionProjection[],
  authoritative: ReadonlyMap<string, string>,
): readonly string[] {
  const errors: string[] = [];
  for (const projection of projections) {
    const status = authoritative.get(projection.id);
    if (!status) {
      errors.push(`${projection.id}: cannot be resolved in the authoritative decision ledger`);
    } else if (status !== projection.status) {
      errors.push(
        `${projection.id}: projected status ${projection.status} disagrees with authoritative status ${status}`,
      );
    }
  }
  return errors;
}

function projectedDecisionStatuses(markdown: string): readonly DecisionProjection[] {
  const statusHeadings = [
    ...markdown.matchAll(/^## (?:Canonical Status To Preserve|Decision Status)\s*$/gim),
  ];
  assert.equal(
    statusHeadings.length,
    1,
    "qualification report must contain exactly one decision status section",
  );
  const table = section(markdown, /^(?:Canonical Status To Preserve|Decision Status)$/i);
  const projections: DecisionProjection[] = [];
  const seen = new Set<string>();
  for (const row of table.split(/\r?\n/).filter((line) => line.trimStart().startsWith("|"))) {
    const cells = row
      .split("|")
      .slice(1, -1)
      .map((cell) => cell.trim());
    assert.ok(cells.length >= 2, `malformed decision projection row: ${row}`);
    const authority = cells[0]!;
    if (authority === "Authority" || /^-+$/.test(authority.replace(/\s/g, ""))) {
      continue;
    }
    const status = cells[1]!.replaceAll("`", "").trim().toLowerCase();
    const singlePattern = /^(?:ADR-\d{4}|OD-\d{3}|UMEQ-\d{3})$/;
    const listPattern =
      /^(?:ADR-\d{4}|OD-\d{3}|UMEQ-\d{3})(?: and (?:ADR-\d{4}|OD-\d{3}|UMEQ-\d{3}))+$/;
    const range = authority.match(/^UMEQ-(\d{3}) through UMEQ-(\d{3})$/);
    let ids: string[];
    if (singlePattern.test(authority)) {
      ids = [authority];
    } else if (listPattern.test(authority)) {
      ids = authority.split(" and ");
    } else if (range) {
      const first = Number(range[1]);
      const last = Number(range[2]);
      assert.ok(first <= last, `reversed decision projection range: ${authority}`);
      ids = [];
      for (let number = first; number <= last; number += 1) {
        ids.push(`UMEQ-${String(number).padStart(3, "0")}`);
      }
    } else {
      assert.fail(`decision projection row has malformed authority: ${authority}`);
    }
    assert.equal(
      new Set(ids).size,
      ids.length,
      `duplicate decision projection within row: ${authority}`,
    );
    for (const id of ids) {
      assert.ok(!seen.has(id), `duplicate decision projection for ${id}`);
      seen.add(id);
      projections.push({ id, status });
    }
  }
  return projections;
}

function hasExactPrivateGraphTrigger(text: string): boolean {
  return /\bmeasured runtime-selection\s+or\s+independent-lifecycle\s+needs trigger it\b/i.test(
    text,
  );
}

function gateIsSatisfied(
  id: string,
  ledger: DecisionLedger,
  statuses: ReadonlyMap<string, string>,
  visiting = new Set<string>(),
): boolean {
  if (visiting.has(id)) {
    return false;
  }
  const gate = ledger.implementationGates.find((candidate) => candidate.id === id);
  if (!gate) {
    return false;
  }
  const nextVisiting = new Set(visiting).add(id);
  const requirementSatisfied = (requirement: GateRequirement): boolean => {
    if ("decision" in requirement) {
      return statuses.get(requirement.decision) === requirement.requiredStatus;
    }
    if ("evidence" in requirement) {
      return statuses.get(requirement.evidence) === requirement.requiredStatus;
    }
    return (
      requirement.requiredStatus === "satisfied" &&
      gateIsSatisfied(requirement.gate, ledger, statuses, nextVisiting)
    );
  };
  if (gate.mode === "all") {
    return (gate.allOf ?? []).every(requirementSatisfied);
  }
  if (gate.mode === "exactly-one-path") {
    return (gate.paths ?? []).filter((path) => path.allOf.every(requirementSatisfied)).length === 1;
  }
  throw new Error(`${gate.id}: unsupported gate mode ${String(gate.mode)}`);
}

interface PublicationConsumerEvidence {
  readonly consumerRepository: string;
  readonly sourceRevision: string;
  readonly packageName: string;
  readonly packageVersion: string;
  readonly packageDigest: string;
  readonly conformanceVersion: string;
  readonly implementationId: string;
  readonly evidenceReference: string;
  readonly evidenceDigest: string;
}

type PublicationEvidenceResolver = (reference: string) => Promise<Uint8Array | undefined>;

function canonicalPublicationRepository(value: string): string | null {
  if (!/^[a-z0-9][a-z0-9_.-]*\/[a-z0-9][a-z0-9_.-]*$/.test(value) || value.endsWith(".git")) {
    return null;
  }
  return value;
}

async function derivePublicationConsumerStatus(
  records: readonly PublicationConsumerEvidence[],
  resolveEvidence: PublicationEvidenceResolver,
): Promise<"proven" | "not-proven"> {
  if (records.length !== 2) {
    return "not-proven";
  }
  const [baseline] = records;
  if (!baseline) {
    return "not-proven";
  }
  const exactIdentity = records.every(
    (record) =>
      record.packageName === baseline.packageName &&
      record.packageVersion === baseline.packageVersion &&
      record.packageDigest === baseline.packageDigest &&
      record.conformanceVersion === baseline.conformanceVersion,
  );
  const validEvidence = records.every(
    (record) =>
      canonicalPublicationRepository(record.consumerRepository) !== null &&
      /^[0-9a-f]{40}$/.test(record.sourceRevision) &&
      /^@agent-teams\/[a-z0-9][a-z0-9._-]*$/.test(record.packageName) &&
      CONFORMANCE_VERSION.test(record.packageVersion) &&
      /^sha256:[0-9a-f]{64}$/.test(record.packageDigest) &&
      CONFORMANCE_VERSION.test(record.conformanceVersion) &&
      /^[a-z0-9][a-z0-9.-]*$/.test(record.implementationId) &&
      /^evidence:[a-z0-9][a-z0-9./_-]*$/.test(record.evidenceReference) &&
      /^sha256:[0-9a-f]{64}$/.test(record.evidenceDigest),
  );
  if (!validEvidence) {
    return "not-proven";
  }
  const resolvedEvidence = await Promise.all(
    records.map(async (record) => {
      const bytes = await resolveEvidence(record.evidenceReference);
      return bytes === undefined
        ? undefined
        : `sha256:${createHash("sha256").update(bytes).digest("hex")}`;
    }),
  );
  const evidenceMatches = resolvedEvidence.every(
    (digest, index) => digest === records[index]?.evidenceDigest,
  );
  const independentlyOwned =
    new Set(records.map((record) => canonicalPublicationRepository(record.consumerRepository)))
      .size === records.length &&
    new Set(records.map((record) => record.implementationId)).size === records.length &&
    new Set(records.map((record) => record.evidenceReference)).size === records.length &&
    new Set(records.map((record) => record.evidenceDigest)).size === records.length;
  return exactIdentity && evidenceMatches && independentlyOwned ? "proven" : "not-proven";
}

function requirementKey(requirement: GateRequirement): string {
  if ("decision" in requirement) {
    return `decision:${requirement.decision}=${requirement.requiredStatus}`;
  }
  if ("evidence" in requirement) {
    return `evidence:${requirement.evidence}=${requirement.requiredStatus}`;
  }
  return `gate:${requirement.gate}=${requirement.requiredStatus}`;
}

function assertMarkers(text: string, markers: readonly RegExp[], context: string): void {
  for (const marker of markers) {
    assert.match(text, marker, `${context} is missing ${marker}`);
  }
}

function gateRequirements(
  gate: DecisionLedger["implementationGates"][number],
): readonly GateRequirement[] {
  return [...(gate.allOf ?? []), ...(gate.paths ?? []).flatMap((path) => path.allOf)];
}

test("Markdown qualification parsing is independent of checkout line endings", () => {
  const document = parseMarkdown(
    "portable.md",
    "---\r\nid: ADR-TEST\r\nstatus: accepted\r\n---\r\n\r\n# Portable\r\n",
  );

  assert.equal(document.metadata.id, "ADR-TEST");
  assert.equal(document.metadata.status, "accepted");
  assert.equal(
    document.body,
    "---\r\nid: ADR-TEST\r\nstatus: accepted\r\n---\r\n\r\n# Portable\r\n",
  );
  const crlfDecision = section(
    `${document.body}\r\n## Decision\r\nA private graph is allowed only after measured runtime-selection or independent-lifecycle needs trigger it.\r\n`,
    /^Decision$/,
  );
  assert.match(crlfDecision, /private graph is allowed only after/i);
  assert.ok(hasExactPrivateGraphTrigger(crlfDecision));
});

test("decision ledger is referentially sound and records current implementation gates", async () => {
  const ledgerPath = resolve(dossier, "decision-ledger.yaml");
  const ledger = parse(await readFile(ledgerPath, "utf8")) as DecisionLedger;
  const currentState = await readFile(resolve(dossier, "current-state.md"), "utf8");

  assert.ok(ledger.schemaVersion >= 2);
  assert.equal(ledger.sourceRepository, "agent-teams-ai/extension-foundation");
  assert.equal(ledger.sourcePurpose, "immutable-analyzed-baseline");
  assert.match(ledger.sourceRevision, /^[0-9a-f]{40}$/);
  const documentedRevision = currentState.match(
    /`agent-teams-ai\/extension-foundation` \| `([0-9a-f]{40})`/,
  )?.[1];
  assert.equal(documentedRevision, ledger.sourceRevision);

  const activeEntries = [...ledger.entries, ...ledger.externalDecisionGates];
  const identifiers = [
    ...activeEntries.map((entry) => entry.id),
    ...ledger.retiredIdentifiers.map((entry) => entry.id),
    ...ledger.requirementDefinitions.map((entry) => entry.id),
    ...ledger.implementationGates.map((entry) => entry.id),
  ];
  assert.equal(
    new Set(identifiers).size,
    identifiers.length,
    "ledger identifiers must be globally unique",
  );
  assert.ok(
    ledger.entries
      .filter((entry) => entry.approvalRequired)
      .every((entry) => entry.status === "open" && entry.authority.length > 0),
  );
  assert.ok(
    ledger.externalDecisionGates.every((entry) => entry.approvalTrackedBy === "adr-lifecycle"),
  );

  const decisionIds = new Set([
    ...activeEntries.map((entry) => entry.id),
    ...ledger.requirementDefinitions
      .filter((entry) => entry.kind === "decision")
      .map((entry) => entry.id),
  ]);
  const evidenceIds = new Set(
    ledger.requirementDefinitions
      .filter((entry) => entry.kind === "evidence")
      .map((entry) => entry.id),
  );
  const gateIds = new Set(ledger.implementationGates.map((entry) => entry.id));
  const usedDefinitions = new Set<string>();
  const gateDependencies = new Map<string, string[]>();

  for (const gate of ledger.implementationGates) {
    assert.ok(gate.appliesTo.length > 0, `${gate.id} must name its protected phase`);
    assert.ok(
      ["all", "exactly-one-path"].includes(gate.mode),
      `${gate.id} has unsupported mode ${String(gate.mode)}`,
    );
    if (gate.mode === "all") {
      assert.ok((gate.allOf?.length ?? 0) > 0, `${gate.id} requires allOf entries`);
      assert.equal(gate.paths, undefined, `${gate.id} cannot mix allOf and paths`);
    } else {
      assert.ok((gate.paths?.length ?? 0) > 0, `${gate.id} requires alternative paths`);
      assert.equal(gate.allOf, undefined, `${gate.id} cannot mix allOf and paths`);
      assert.equal(
        new Set(gate.paths?.map((path) => path.id)).size,
        gate.paths?.length,
        `${gate.id} path IDs must be unique`,
      );
      assert.ok(
        gate.paths?.every((path) => path.allOf.length > 0),
        `${gate.id} paths require allOf entries`,
      );
    }
    gateDependencies.set(gate.id, []);
    for (const requirement of gateRequirements(gate)) {
      const keys = ["decision", "evidence", "gate"].filter((key) => key in requirement);
      assert.equal(keys.length, 1, `${gate.id} requirement must have one typed reference`);
      assert.ok(requirement.requiredStatus.length > 0);
      if ("decision" in requirement) {
        assert.ok(
          decisionIds.has(requirement.decision),
          `${gate.id} references unknown decision ${requirement.decision}`,
        );
        if (ledger.requirementDefinitions.some((entry) => entry.id === requirement.decision)) {
          usedDefinitions.add(requirement.decision);
        }
      } else if ("evidence" in requirement) {
        assert.ok(
          evidenceIds.has(requirement.evidence),
          `${gate.id} references unknown evidence ${requirement.evidence}`,
        );
        usedDefinitions.add(requirement.evidence);
      } else {
        assert.ok(
          gateIds.has(requirement.gate),
          `${gate.id} references unknown gate ${requirement.gate}`,
        );
        assert.notEqual(requirement.gate, gate.id);
        gateDependencies.get(gate.id)!.push(requirement.gate);
      }
    }
  }
  assert.deepEqual(
    [...usedDefinitions].sort(),
    ledger.requirementDefinitions.map((entry) => entry.id).sort(),
    "every requirement definition must protect an implementation gate",
  );

  const visiting = new Set<string>();
  const visited = new Set<string>();
  const visit = (id: string): void => {
    if (visited.has(id)) {
      return;
    }
    assert.ok(!visiting.has(id), `implementation gate cycle at ${id}`);
    visiting.add(id);
    for (const dependency of gateDependencies.get(id) ?? []) {
      visit(dependency);
    }
    visiting.delete(id);
    visited.add(id);
  };
  for (const id of gateIds) {
    visit(id);
  }

  const publicationGate = ledger.implementationGates.find(
    (gate) => gate.id === "phase-3-package-publication",
  );
  assert.ok(publicationGate, "publication gate is required");
  const expectedPublicationRequirements = [
    "gate:phase-3-package-admission=satisfied",
    "decision:UMEQ-012=resolved",
    "decision:UMEQ-014=resolved",
    "decision:UMEQ-015=resolved",
    "decision:ADR-0014=accepted",
    "evidence:PACKAGE-1=passed",
    "evidence:public-api-report=passed",
    "evidence:immutable-package-admission-record=verified",
    "evidence:package-release-promotion-verification=passed",
    "decision:foundation-package-admission-decision=accepted",
    "decision:foundation-package-publication-decision=accepted",
  ].sort();
  assert.deepEqual(
    (publicationGate.allOf ?? []).map(requirementKey).sort(),
    expectedPublicationRequirements,
  );
  const publicationStatuses = new Map<string, string>([
    ["ADR-0015", "accepted"],
    ["adr-0013-package-admission-basis", "proven"],
    ["immutable-package-admission-record", "verified"],
    ["independent-conformance", "passed"],
    ["foundation-package-admission-decision", "accepted"],
    ["UMEQ-012", "resolved"],
    ["UMEQ-014", "resolved"],
    ["UMEQ-015", "resolved"],
    ["ADR-0014", "accepted"],
    ["PACKAGE-1", "passed"],
    ["public-api-report", "passed"],
    ["package-release-promotion-verification", "passed"],
    ["foundation-package-publication-decision", "accepted"],
  ]);
  assert.equal(gateIsSatisfied(publicationGate.id, ledger, publicationStatuses), true);
  for (const id of [...publicationStatuses.keys()]) {
    const status = publicationStatuses.get(id)!;
    publicationStatuses.delete(id);
    assert.equal(
      gateIsSatisfied(publicationGate.id, ledger, publicationStatuses),
      false,
      `${id} must be mandatory`,
    );
    publicationStatuses.set(id, status);
  }

  const semanticAdmissionGate = ledger.implementationGates.find(
    (gate) => gate.id === "phase-3-module-semantic-package-admission",
  );
  const semanticPublicationGate = ledger.implementationGates.find(
    (gate) => gate.id === "phase-3-module-semantic-package-publication",
  );
  assert.deepEqual((semanticAdmissionGate?.allOf ?? []).map(requirementKey).sort(), [
    "gate:foundation-semantic-extraction=satisfied",
    "gate:phase-3-package-admission=satisfied",
  ]);
  assert.deepEqual((semanticPublicationGate?.allOf ?? []).map(requirementKey).sort(), [
    "evidence:publication-independent-consumers=proven",
    "gate:phase-3-module-semantic-package-admission=satisfied",
    "gate:phase-3-package-publication=satisfied",
  ]);
  const publicationEvidencePayloads = new Map<string, Uint8Array>([
    ["evidence:agent-runtime/module-kernel", Buffer.from("agent-runtime conformance\n")],
    ["evidence:orchestrator/module-kernel", Buffer.from("orchestrator conformance\n")],
  ]);
  const publicationEvidenceDigest = (reference: string): string => {
    const bytes = publicationEvidencePayloads.get(reference);
    assert.ok(bytes, `missing publication evidence fixture ${reference}`);
    return `sha256:${createHash("sha256").update(bytes).digest("hex")}`;
  };
  const resolvePublicationEvidence: PublicationEvidenceResolver = async (reference) =>
    publicationEvidencePayloads.get(reference);
  const consumerEvidence: readonly PublicationConsumerEvidence[] = [
    {
      consumerRepository: "agent-teams-ai/agent-runtime",
      sourceRevision: "a".repeat(40),
      packageName: "@agent-teams/module-kernel",
      packageVersion: "1.0.0",
      packageDigest: `sha256:${"b".repeat(64)}`,
      conformanceVersion: "1.0.0",
      implementationId: "agent-runtime-module-adapter",
      evidenceReference: "evidence:agent-runtime/module-kernel",
      evidenceDigest: publicationEvidenceDigest("evidence:agent-runtime/module-kernel"),
    },
    {
      consumerRepository: "agent-teams-ai/agent-teams-orchestrator",
      sourceRevision: "d".repeat(40),
      packageName: "@agent-teams/module-kernel",
      packageVersion: "1.0.0",
      packageDigest: `sha256:${"b".repeat(64)}`,
      conformanceVersion: "1.0.0",
      implementationId: "orchestrator-module-adapter",
      evidenceReference: "evidence:orchestrator/module-kernel",
      evidenceDigest: publicationEvidenceDigest("evidence:orchestrator/module-kernel"),
    },
  ];
  assert.equal(
    await derivePublicationConsumerStatus(consumerEvidence, resolvePublicationEvidence),
    "proven",
  );
  assert.equal(
    await derivePublicationConsumerStatus(
      [consumerEvidence[0]!, consumerEvidence[0]!],
      resolvePublicationEvidence,
    ),
    "not-proven",
  );
  assert.equal(
    await derivePublicationConsumerStatus(
      [
        consumerEvidence[0]!,
        { ...consumerEvidence[1]!, packageDigest: `sha256:${"f".repeat(64)}` },
      ],
      resolvePublicationEvidence,
    ),
    "not-proven",
  );
  assert.equal(
    await derivePublicationConsumerStatus(
      [
        consumerEvidence[0]!,
        { ...consumerEvidence[1]!, consumerRepository: "agent-teams-ai/agent-runtime.git" },
      ],
      resolvePublicationEvidence,
    ),
    "not-proven",
  );
  assert.equal(
    await derivePublicationConsumerStatus(
      [consumerEvidence[0]!, { ...consumerEvidence[1]!, packageName: "" }],
      resolvePublicationEvidence,
    ),
    "not-proven",
  );
  assert.equal(
    await derivePublicationConsumerStatus(consumerEvidence, async () => Buffer.from("tampered\n")),
    "not-proven",
  );
  const semanticStatuses = new Map(publicationStatuses);
  semanticStatuses.set("second-independent-consumer", "proven");
  semanticStatuses.set("cross-consumer-conformance", "passed");
  semanticStatuses.set(
    "independent-consumer-provider-verification",
    "authenticated-independent-ownership-verified",
  );
  semanticStatuses.set("foundation-semantic-extraction-decision", "accepted");
  semanticStatuses.set(
    "publication-independent-consumers",
    await derivePublicationConsumerStatus(consumerEvidence, resolvePublicationEvidence),
  );
  assert.equal(gateIsSatisfied(semanticPublicationGate!.id, ledger, semanticStatuses), true);
  semanticStatuses.delete("publication-independent-consumers");
  assert.equal(gateIsSatisfied(semanticPublicationGate!.id, ledger, semanticStatuses), false);

  const hostSafetyGate = ledger.implementationGates.find(
    (gate) => gate.id === "production-extension-host-safety-core",
  );
  const manualInstallGate = ledger.implementationGates.find(
    (gate) => gate.id === "manual-exact-digest-installation",
  );
  const managedInstallGate = ledger.implementationGates.find(
    (gate) => gate.id === "managed-channel-installation",
  );
  const installationRouteGate = ledger.implementationGates.find(
    (gate) => gate.id === "phase-5-installation-trust-route",
  );
  assert.ok(hostSafetyGate && manualInstallGate && managedInstallGate && installationRouteGate);
  assert.doesNotMatch(
    JSON.stringify(hostSafetyGate),
    /manual-digest-revocation-profile|managed-channel-tuf-currentness-profile/u,
  );
  assert.deepEqual((manualInstallGate.allOf ?? []).map(requirementKey).sort(), [
    "evidence:manual-digest-revocation-profile=verified",
    "gate:production-extension-host-safety-core=satisfied",
  ]);
  assert.deepEqual((managedInstallGate.allOf ?? []).map(requirementKey).sort(), [
    "decision:UMEQ-018=resolved",
    "evidence:managed-channel-tuf-currentness-profile=verified",
    "gate:production-extension-host-safety-core=satisfied",
  ]);
  assert.deepEqual(installationRouteGate.paths?.map((path) => path.id).sort(), [
    "managed-channel",
    "manual-exact-digest",
  ]);
  const hostSafetyStatuses = new Map<string, string>([
    ["ADR-0011", "accepted"],
    ["UMEQ-012", "resolved"],
    ["lifecycle-semantic-review", "verified"],
    ["production-host-evidence", "production-proven"],
  ]);
  const globallyQualifiedTrustProfiles = new Map(hostSafetyStatuses)
    .set("manual-digest-revocation-profile", "verified")
    .set("UMEQ-018", "resolved")
    .set("managed-channel-tuf-currentness-profile", "verified");
  const manualStatuses = new Map(globallyQualifiedTrustProfiles).set(
    "installation-trust-route-binding",
    "manual-exact-digest",
  );
  const managedStatuses = new Map(globallyQualifiedTrustProfiles).set(
    "installation-trust-route-binding",
    "managed-channel",
  );
  assert.equal(gateIsSatisfied(installationRouteGate.id, ledger, manualStatuses), true);
  assert.equal(gateIsSatisfied(installationRouteGate.id, ledger, managedStatuses), true);
  assert.equal(
    gateIsSatisfied(installationRouteGate.id, ledger, globallyQualifiedTrustProfiles),
    false,
  );
  assert.equal(
    gateIsSatisfied(
      installationRouteGate.id,
      ledger,
      new Map(globallyQualifiedTrustProfiles).set(
        "installation-trust-route-binding",
        "caller-filtered",
      ),
    ),
    false,
    "caller-selected or missing route evidence cannot choose installation trust",
  );

  const authoritativeStatuses = new Map<string, string>([
    ...ledger.entries.map((entry) => [entry.id, entry.status] as const),
    ...ledger.externalDecisionGates.map((entry) => [entry.id, entry.status] as const),
  ]);
  for (const directory of [decisions, openDecisions]) {
    for (const name of (await readdir(directory)).filter((candidate) =>
      candidate.endsWith(".md"),
    )) {
      const document = await readMarkdown(resolve(directory, name));
      if (
        typeof document.metadata.id === "string" &&
        typeof document.metadata.status === "string"
      ) {
        const existing = authoritativeStatuses.get(document.metadata.id);
        assert.ok(
          existing === undefined || existing === document.metadata.status,
          `${document.metadata.id}: decision metadata disagrees with the authoritative ledger status ${existing}`,
        );
        if (existing === undefined) {
          authoritativeStatuses.set(document.metadata.id, document.metadata.status);
        }
      }
    }
  }
  const nightlyDirectory = resolve(dossier, "nightly");
  const statusProjectionDocuments: string[] = [];
  for (const name of (await readdir(nightlyDirectory)).filter((candidate) =>
    candidate.endsWith(".md"),
  )) {
    const contents = await readFile(resolve(nightlyDirectory, name), "utf8");
    if (!/^## (?:Decision Status|Canonical Status To Preserve)\s*$/im.test(contents)) {
      continue;
    }
    statusProjectionDocuments.push(name);
    const projections = projectedDecisionStatuses(contents);
    assert.deepEqual(
      projections.map((projection) => projection.id).sort(),
      [...EXPECTED_NIGHTLY_STATUS_IDS].sort(),
      `${name} status projection coverage`,
    );
    assert.deepEqual(
      validateDecisionProjections(projections, authoritativeStatuses),
      [],
      `${name} status projection`,
    );
  }
  assert.deepEqual(statusProjectionDocuments.sort(), [
    "01-executive-report.md",
    "02-principles-matrix.md",
    "11-approval-ready-adr-list.md",
  ]);
  assert.match(
    validateDecisionProjections(
      [{ id: "ADR-0013", status: "proposed" }],
      authoritativeStatuses,
    )[0] ?? "",
    /disagrees with authoritative status superseded/,
  );
  assert.throws(
    () =>
      projectedDecisionStatuses(
        "## Decision Status\n\n| Authority | Current status |\n| --- | --- |\n| ADR_0013 | `accepted` |\n",
      ),
    /malformed authority/,
  );
  assert.throws(
    () =>
      projectedDecisionStatuses(
        "## Decision Status\n\n| Authority | Current status |\n| --- | --- |\n| UMEQ-018 through UMEQ-017 | `open` |\n",
      ),
    /reversed decision projection range/,
  );
  assert.throws(
    () =>
      projectedDecisionStatuses(
        "## Decision Status\n\n| Authority | Current status |\n| --- | --- |\n| ADR-0013x | `accepted` |\n",
      ),
    /malformed authority/,
  );
  assert.throws(
    () =>
      projectedDecisionStatuses(
        "## Decision Status\n\n| Authority | Current status |\n| --- | --- |\n| ADR-0013 and ADR-0013 | `accepted` |\n",
      ),
    /duplicate decision projection within row/,
  );
  assert.throws(
    () =>
      projectedDecisionStatuses(
        "## Decision Status\n\n| Authority | Current status |\n| --- | --- |\n| ADR-0013 | `accepted` |\n\n## Canonical Status To Preserve\n",
      ),
    /exactly one decision status section/,
  );

  const exactPathLedger = {
    ...ledger,
    implementationGates: [
      {
        id: "exact-path-fixture",
        appliesTo: ["test"],
        mode: "exactly-one-path" as const,
        paths: [
          { id: "a", allOf: [{ evidence: "a", requiredStatus: "passed" }] },
          { id: "b", allOf: [{ evidence: "b", requiredStatus: "passed" }] },
        ],
      },
    ],
  };
  assert.equal(
    gateIsSatisfied("exact-path-fixture", exactPathLedger, new Map([["a", "passed"]])),
    true,
  );
  assert.equal(
    gateIsSatisfied(
      "exact-path-fixture",
      exactPathLedger,
      new Map([
        ["a", "passed"],
        ["b", "passed"],
      ]),
    ),
    false,
  );
  const invalidModeLedger = {
    ...exactPathLedger,
    implementationGates: [{ ...exactPathLedger.implementationGates[0]!, mode: "typo" as "all" }],
  };
  assert.throws(
    () => gateIsSatisfied("exact-path-fixture", invalidModeLedger, new Map()),
    /unsupported gate mode/,
  );
  assert.match(
    validateDecisionProjections(
      [{ id: "ADR-9999", status: "accepted" }],
      authoritativeStatuses,
    )[0] ?? "",
    /cannot be resolved/,
  );

  const serializedGates = JSON.stringify(ledger.implementationGates);
  assertMarkers(
    serializedGates,
    [
      /ADR-0015/,
      /second-independent-consumer/,
      /foundation-(?:semantic-)?extraction-decision[^}]*accepted/i,
    ],
    "decision ledger gates",
  );
  const phaseZeroGate = ledger.implementationGates.find(
    (gate) => gate.id === "phase-0-static-composition-rehearsal",
  );
  assert.ok(phaseZeroGate, "phase-0 static composition rehearsal gate is required");
  assert.deepEqual(
    gateRequirements(phaseZeroGate).map((requirement) =>
      "decision" in requirement ? requirement.decision : null,
    ),
    ["ADR-0015", "ADR-0014", "owning-product-feature-decision"],
  );
  const phaseOneGate = ledger.implementationGates.find(
    (gate) => gate.id === "phase-1-static-module-authoring",
  );
  assert.ok(phaseOneGate, "phase-1 static authoring gate is required");
  assert.equal(
    gateRequirements(phaseOneGate).some(
      (requirement) =>
        "evidence" in requirement &&
        requirement.evidence === "module-authoring-governance-successor",
    ),
    false,
  );
  assert.equal(
    ledger.requirementDefinitions.some(
      (entry) => entry.id === "module-authoring-governance-successor",
    ),
    false,
  );
  assert.ok(
    gateRequirements(phaseOneGate).some(
      (requirement) =>
        "evidence" in requirement && requirement.evidence === "static-authoring-trigger",
    ),
  );
  const semanticExtractionGate = ledger.implementationGates.find(
    (gate) => gate.id === "foundation-semantic-extraction",
  );
  assert.ok(semanticExtractionGate, "foundation semantic extraction gate is required");
  assert.ok(
    gateRequirements(semanticExtractionGate).some(
      (requirement) =>
        "evidence" in requirement &&
        requirement.evidence === "independent-consumer-provider-verification" &&
        requirement.requiredStatus === "authenticated-independent-ownership-verified",
    ),
    "shared extraction must independently verify consumer/provider ownership",
  );

  const knownUmeqIds = new Set([
    ...ledger.entries.map((entry) => entry.id),
    ...ledger.retiredIdentifiers.map((entry) => entry.id),
  ]);
  for (const name of (await readdir(dossier)).filter((name) => /\.(?:md|ya?ml)$/.test(name))) {
    const contents = await readFile(resolve(dossier, name), "utf8");
    for (const id of contents.match(/\bUMEQ-[A-Z0-9-]+\b/g) ?? []) {
      assert.ok(knownUmeqIds.has(id), `${name} references unledgered ${id}`);
    }
  }

  for (const entry of [...activeEntries, ...ledger.requirementDefinitions]) {
    const [relativePath, fragment] = entry.detail.split("#", 2);
    const targetPath = resolve(dirname(ledgerPath), relativePath!);
    const contents = await readFile(targetPath, "utf8");
    if (fragment) {
      const anchors = [...contents.matchAll(/^#{1,6}\s+(.+)$/gm)].map((match) =>
        markdownAnchor(match[1]!),
      );
      assert.ok(anchors.includes(fragment), `${entry.id} has a stale detail anchor`);
    }
  }
});

test("superseded ADR-0013 retains its safeguards through accepted ADR-0015", async () => {
  const adr13 = await findDocumentById(decisions, "ADR-0013");
  const adr15 = await findDocumentById(decisions, "ADR-0015");
  assert.equal(adr13.metadata.status, "superseded");
  assert.deepEqual(adr13.metadata.superseded_by, ["ADR-0015"]);
  assert.deepEqual(adr13.metadata.supersedes, ["ADR-0012"]);
  assert.equal(adr15.metadata.status, "accepted");
  assert.deepEqual(adr15.metadata.supersedes, ["ADR-0013"]);

  const decision = section(adr13.body, /^(?:Decision|Accepted Decision)$/i);
  assertMarkers(
    decision,
    [
      /(?:orthogonal|distinct)[\s\S]{0,120}(?:roles|boundaries)|(?:roles|boundaries)[\s\S]{0,120}(?:orthogonal|distinct)/i,
      /(?:reusable|product-scoped)?\s*librar(?:y|ies)(?: core)?/i,
      /module adapter/i,
      /plugin artifact/i,
      /Product-first composition/i,
      /Product-local feature code and static Pure DI composition are the default/i,
      /two (?:real )?independently authored consumers/i,
      /(?:separate|explicit) accepted extraction decision/i,
    ],
    "ADR-0013 Decision section",
  );
  assert.match(decision, /ADR-0012[\s\S]{0,160}(?:incorporat|preserv|cumulative)/i);
  assert.ok(
    hasExactPrivateGraphTrigger(decision),
    "ADR-0013 Decision must contain the exact private-graph trigger",
  );
  assert.doesNotMatch(
    decision,
    /first consumer[^.]{0,160}(?:public SPI|Foundation package)[^.]{0,80}(?:publish|admit)/i,
  );
  const successorDecision = section(adr15.body, /^(?:Decision|Accepted Decision)$/i);
  assert.match(successorDecision, /feature, library, package, module-adapter/i);
  assert.match(successorDecision, /Get Modular is an independent product-neutral library/i);
  assert.match(
    successorDecision,
    /Foundation does not become their[\s\S]{0,20}operational authority/i,
  );
  assert.match(successorDecision, /adoption adapters do not count as independent implementations/i);
  assert.match(
    successorDecision,
    /stable public plugin SPI[\s\S]{0,180}independently authored implementations/i,
  );
  assert.match(
    successorDecision,
    /measured runtime-selection[\s\S]{0,20}or independent-lifecycle needs trigger it/i,
  );
});

test("accepted ADR-0014 records evidence only and grants no production surface", async () => {
  const adr14 = await findDocumentById(decisions, "ADR-0014");
  assert.equal(adr14.metadata.status, "accepted");
  const decision = section(adr14.body, /^(?:Decision|Accepted Decision)$/i);
  assert.match(decision, /measured runtime-selection or independent-lifecycle trigger/i);
  const noAuthorityStatement = decision
    .split(/\r?\n\s*\r?\n/)
    .find(
      (paragraph) =>
        /(?:does not|no)[\s\S]{0,40}(?:authorize|admit|approve|authority)/i.test(paragraph) &&
        /Foundation package/i.test(paragraph) &&
        /public SPI/i.test(paragraph) &&
        /(?:production module runtime|graph host)/i.test(paragraph),
    );
  assert.ok(
    noAuthorityStatement,
    "ADR-0014 must deny all three production authorizations together",
  );
});

test("OD-003 stays open without embedding accepted normative decisions", async () => {
  const od3 = await findDocumentById(openDecisions, "OD-003");
  assert.equal(od3.metadata.status, "open");
  assert.doesNotMatch(od3.body, /^#{1,6}\s+Resolved Sub-?Decisions\s*$/gim);
  assert.doesNotMatch(
    od3.body,
    /approved the following foundations[\s\S]{0,80}no longer alternatives/i,
  );

  const acceptedReferences = Array.isArray(od3.metadata.related)
    ? od3.metadata.related.filter((id) => /^ADR-\d{4}$/.test(String(id)))
    : [];
  assert.ok(acceptedReferences.includes("ADR-0013"));
  assert.ok(acceptedReferences.includes("ADR-0014"));
  assert.ok(acceptedReferences.includes("ADR-0015"));
  for (const id of acceptedReferences) {
    const adr = await findDocumentById(decisions, String(id));
    const expectedStatus = id === "ADR-0013" ? "superseded" : "accepted";
    assert.equal(adr.metadata.status, expectedStatus, `OD-003 has an invalid status for ${id}`);
  }
});

test("the dossier has one trigger-gated roadmap with static Pure DI first", async () => {
  const roadmap = await Promise.all(
    [
      "current-state.md",
      "final-recommendation.md",
      "invariant-map.md",
      "module-graph.md",
      "product-adoption.md",
      "nightly/06-dependency-graph-and-di-decision.md",
    ].map((name) => readFile(resolve(dossier, name), "utf8")),
  ).then((files) => files.join("\n"));

  assertMarkers(
    roadmap,
    [
      /(?:Phase 1|first)[\s\S]{0,220}(?:static|compile-time) Pure DI[\s\S]{0,220}(?:rehearsal|slice)/i,
      /static Pure DI rehearsal[\s\S]{0,180}private (?:product )?graph only after/i,
      /private (?:product )?graph[\s\S]{0,180}(?:only after|measured)/i,
      /(?:Agent Runtime|\bAR\b)[\s\S]{0,220}descriptor[\s\S]{0,220}not[\s\S]{0,100}(?:second|independent)[\s\S]{0,80}(?:graph|lifecycle) consumer/i,
    ],
    "roadmap",
  );
  assert.doesNotMatch(roadmap, /(?:current|recommended|Phase 1)[^\n]{0,140}graph[- ]first/i);
  assert.doesNotMatch(
    roadmap,
    /graph[\s\S]{0,80}(?:before|precedes)[\s\S]{0,80}(?:static|compile-time) Pure DI/i,
  );
  assert.doesNotMatch(
    roadmap,
    /(?:composition|configuration|ownership) defects[\s\S]{0,120}(?:trigger|eligible|private (?:product )?graph)/i,
    "composition defects are deletion evidence, not an accepted private-graph trigger",
  );
  assert.doesNotMatch(
    roadmap,
    /runtime provider\s+selection,\s*variable dependencies,\s*or independently managed lifecycle/i,
    "dependency variability cannot become a third private-graph trigger",
  );

  assert.equal(
    hasExactPrivateGraphTrigger("A private graph may be useful when operational complexity grows."),
    false,
    "a broader related condition must not activate the private-graph gate",
  );
});

test("identity and build descriptions preserve a single inert metadata authority", async () => {
  const graph = await readFile(resolve(dossier, "module-graph.md"), "utf8");
  assertMarkers(
    graph,
    [
      /exactly one metadata authority[\s\S]{0,120}module-local[\s\S]{0,120}inert data/i,
      /generated TypeScript handles/i,
      /\brequired\b[\s\S]{0,80}\boptional\b[\s\S]{0,80}\bmany\b/i,
      /Every resolved slot[\s\S]{0,100}explicit coordinate/i,
      /profile supplies selections/i,
      /(?:null|none)[\s\S]{0,120}(?:optional|slot)|optional[\s\S]{0,120}(?:null|none)/i,
      /ordered (?:provider )?(?:list|bindings|collection)/i,
      /Discovery parses[\s\S]{0,100}never imports\s+TypeScript/i,
      /executes a getter or decorator/i,
      /resolves the activation[\s\S]{0,20}entrypoint/i,
    ],
    "module graph",
  );
  assert.doesNotMatch(
    graph,
    /(?:hand-maintained|global) (?:registry|catalog)[\s\S]{0,100}(?:canonical|authoritative) source/i,
  );
});

test("lifecycle semantics are fail-closed, durable, and explicitly ordered", async () => {
  const lifecycle = await readFile(resolve(dossier, "lifecycle-and-concurrency.md"), "utf8");
  const graph = await readFile(resolve(dossier, "module-graph.md"), "utf8");
  assert.match(
    `${graph}\n${lifecycle}`,
    /selected provider[\s\S]{0,120}(?:failure|fails)[\s\S]{0,100}(?:abort|fail)/i,
  );
  assertMarkers(
    lifecycle,
    [
      /three[\s\S]{0,50}non-renewable absolute\s+(?:deadlines|horizons)/i,
      /expectedDesiredHead[\s\S]{0,100}expectedActiveHead[\s\S]{0,180}(?:serialized|compare)/i,
      /durable[\s\S]{0,100}(?:restart_required[\s\S]{0,100}high-water|high-water[\s\S]{0,100}restart_required)/i,
      /staged runtime[\s\S]{0,100}pins?/i,
      /state migration gate/i,
      /StateCustodyAuthorization/,
      /AdmissionRequestFingerprint[\s\S]{0,500}cannot include an[\s\S]{0,120}admission receipt/i,
      /AuthorityClockCutoff[\s\S]{0,220}clock domain and epoch[\s\S]{0,160}decision revision/i,
      /ModuleActivationIntent[\s\S]{0,120}authorityScope[\s\S]{0,120}candidateGeneration[\s\S]{0,120}runtimeGeneration[\s\S]{0,120}moduleId[\s\S]{0,100}moduleActivationGeneration[\s\S]{0,100}attemptId/i,
      /LifecycleIntent[\s\S]{0,180}runtimeSetDigest[\s\S]{0,100}expectedRuntimeCount/i,
      /RuntimeLifecycleIntent[\s\S]{0,160}authorityScope[\s\S]{0,120}runtimeGeneration/i,
      /DeactivationIntent[\s\S]{0,300}drainDeadline:\s*AuthorityClockCutoff[\s\S]{0,180}terminationReconciliationDeadline:\s*AuthorityClockCutoff/i,
      /separate\s+immutable[\s\S]{0,160}(?:ActivationPlan|activation)[\s\S]{0,160}(?:DrainPlan|drain)[\s\S]{0,160}(?:RetirementPlan|retirement)[\s\S]{0,160}(?:MigrationPlan|migration)/i,
    ],
    "lifecycle model",
  );
  assertMarkers(
    lifecycle,
    [
      /activation\s+(?:DAG|order|projection)/i,
      /drain\s+(?:order|projection)/i,
      /retirement\s+(?:order|projection|follows)/i,
      /migration\s+(?:order|projection|follows)/i,
    ],
    "lifecycle order projections",
  );
  assert.match(
    graph,
    /compiler[\s\S]{0,180}does not claim compile-time knowledge of current routes, invocations,[\s\S]{0,100}custody/i,
  );
  assert.match(
    lifecycle,
    /owning product coordinator[\s\S]{0,120}authoritative current stores[\s\S]{0,160}(?:DrainPlan|RetirementPlan|MigrationPlan)/i,
  );
});

test("trust claims distinguish current evidence from future supply-chain work", async () => {
  const trust = await Promise.all(
    [
      "trust-and-security.md",
      "catalog-and-profiles.md",
      "current-state.md",
      "spike-results.md",
      "final-recommendation.md",
    ].map((name) => readFile(resolve(dossier, name), "utf8")),
  ).then((files) => files.join("\n"));

  assertMarkers(
    trust,
    [
      /`T1` fault-contained[^|]*\|[^|]*fault containment[^|]*(?:not|no)[^|]*(?:sandbox|isolation)/i,
      /audited `T0` built-in/i,
      /direct[- ]digest[\s\S]{0,180}manual[- ]pin[\s\S]{0,180}(?:no|without|not)[\s\S]{0,100}currentness/i,
      /Manual Exact-Digest Revocation Profile[\s\S]{0,500}monotonic `revocationRevision`/i,
      /manual profile makes no freshness or publisher-currentness claim/i,
      /Managed Channel Currentness Profile[\s\S]{0,900}`UMEQ-018`[\s\S]{0,80}TUF/i,
      /stable `PublisherId`[\s\S]{0,160}signing credential/i,
      /ordinary trusted product composition[\s\S]{0,120}outside extension authority/i,
      /invoke BuiltInModuleInstallation[\s\S]{0,900}current candidate generation, runtime generation, and fence/i,
      /does not contain or qualify production OCI\/ORAS, Cosign\/Sigstore or TUF\s+adapters/i,
      /TUF[\s\S]{0,120}(?:before|required prior to)[\s\S]{0,120}mutable (?:managed )?channels/i,
    ],
    "trust-phase evidence",
  );
});

test("qualified identity and extraction controls remain contiguous and authoritative", async () => {
  const antiPatterns = await readFile(resolve(dossier, "anti-patterns.md"), "utf8");
  const moduleGraph = await readFile(resolve(dossier, "module-graph.md"), "utf8");
  const antiPatternIds = [...antiPatterns.matchAll(/^\| (AP-\d{3}) \|/gm)].map((match) => match[1]);
  const numbers = antiPatternIds.map((id) => Number(id!.slice(3)));

  assert.ok(numbers.length >= 96);
  assert.deepEqual(
    numbers,
    Array.from({ length: numbers.length }, (_, index) => index + 1),
  );
  assert.match(
    antiPatterns,
    /AP-080 \| Extract a neutral package without satisfying an accepted ADR-0013 package-admission basis/,
  );
  assert.match(moduleGraph, /`BuiltInModuleInstallation` activation-source identity/);
  assert.match(
    moduleGraph,
    /product\s+authority scope, stable module identity, and immutable implementation\s+digest/,
  );
});

test("OSS comparison distinguishes immutable evidence from orientation research", async () => {
  const policy = await readFile(resolve(dossier, "oss-comparison.md"), "utf8");
  const documentedStatuses = policy.match(
    /marks each source as immutable `([^`]+)`, dated\s+`([^`]+)`, or `([^`]+)`/,
  );
  assert.ok(documentedStatuses, "OSS evidence status authority must remain explicit");
  assert.deepEqual(OSS_EVIDENCE_STATUSES, documentedStatuses.slice(1));
  const lock = parse(await readFile(resolve(repositoryRoot, "pnpm-lock.yaml"), "utf8")) as {
    readonly packages: Readonly<
      Record<string, { readonly resolution?: { readonly integrity?: string } }>
    >;
  };
  const record = parse(await readFile(resolve(dossier, "oss-comparison.yaml"), "utf8")) as {
    readonly schemaVersion: number;
    readonly candidates: readonly OssCandidate[];
  };
  assert.equal(record.schemaVersion, 1);
  assert.deepEqual(validateOssCandidates(record.candidates), []);
  assert.ok(CONFORMANCE_VERSION.test("1.0.0-rc.4"));
  for (const invalid of ["01.0.0", "1.01.0", "1.0.01", "1.0.0-01", "1.0.0-alpha..1"]) {
    assert.ok(!CONFORMANCE_VERSION.test(invalid), `invalid SemVer accepted: ${invalid}`);
  }
  assert.equal(
    new Set(record.candidates.map((candidate) => candidate.id)).size,
    record.candidates.length,
  );
  for (const candidate of record.candidates) {
    if (candidate.evidenceStatus === "orientation") {
      assert.match(candidate.versionOrRevision, /^reviewed-/);
    }
    if (candidate.evidenceStatus === "pinned") {
      assert.doesNotMatch(candidate.versionOrRevision, /^(?:reviewed-|latest$)/);
      assert.ok(
        (candidate.evidence?.length ?? 0) > 0,
        `${candidate.id} requires immutable evidence`,
      );
    }
    if (candidate.evidenceStatus === "qualified-experiment") {
      assert.ok(candidate.evidence?.some((evidence) => evidence.kind === "artifact-digest"));
    }
    for (const evidence of candidate.evidence ?? []) {
      if (evidence.kind === "git-commit") {
        assert.match(
          evidence.repository ?? "",
          /^https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/,
        );
        assert.match(evidence.revision ?? "", /^[0-9a-f]{40}$/);
        assert.equal(evidence.url, `${evidence.repository}/commit/${evidence.revision}`);
      } else if (evidence.kind === "npm-release") {
        assert.match(evidence.version ?? "", CONFORMANCE_VERSION);
        assert.match(evidence.integrity ?? "", /^sha512-[A-Za-z0-9+/]+={0,2}$/);
        assert.equal(
          evidence.url,
          canonicalNpmTarball(evidence.package ?? "", evidence.version ?? ""),
        );
        if (candidate.evidenceStatus !== "orientation") {
          assert.equal(
            evidence.locked,
            true,
            `${candidate.id}: immutable npm evidence must be lock-backed`,
          );
          assert.equal(
            lock.packages[`${evidence.package}@${evidence.version}`]?.resolution?.integrity,
            evidence.integrity,
          );
        }
      } else if (evidence.kind === "artifact-digest") {
        assert.match(evidence.url ?? "", /^https:\/\//);
        assert.match(evidence.digest ?? "", /^sha256:[0-9a-f]{64}$/);
        assert.ok((evidence.command?.length ?? 0) > 0);
      } else {
        assert.fail(`${candidate.id}: unknown evidence kind ${String(evidence.kind)}`);
      }
    }
  }

  const canonicalEvidence: OssEvidence = {
    kind: "npm-release",
    package: "@scope/pkg",
    version: "1.2.3",
    url: "https://registry.npmjs.org/@scope/pkg/-/pkg-1.2.3.tgz",
    integrity: "sha512-AA==",
  };
  const candidate = (evidenceStatus: string, evidence?: readonly OssEvidence[]): OssCandidate => ({
    id: "fixture",
    versionOrRevision: "@scope/pkg@1.2.3",
    evidenceStatus: evidenceStatus as OssCandidate["evidenceStatus"],
    ...(evidence ? { evidence } : {}),
  });
  assert.match(
    validateOssCandidates([candidate("verified", [canonicalEvidence])])[0] ?? "",
    /unknown evidenceStatus/,
  );
  assert.match(
    validateOssCandidates([candidate("pinned")])[0] ?? "",
    /requires executable immutable evidence/,
  );
  assert.match(
    validateOssCandidates([candidate("pinned", [canonicalEvidence])]).join("\n"),
    /immutable npm evidence must be lock-backed/,
  );
  assert.match(
    validateOssCandidates([
      candidate("pinned", [{ ...canonicalEvidence, package: "npm:@scope/pkg" }]),
    ])[0] ?? "",
    /canonical registry tarball URL/,
  );
  assert.match(
    validateOssCandidates([
      candidate("pinned", [
        {
          kind: "mutable-page",
          url: "https://example.invalid/latest",
          digest: `sha256:${"a".repeat(64)}`,
          command: "curl latest",
        } as unknown as OssEvidence,
      ]),
    ])[0] ?? "",
    /unknown evidence kind/,
  );
  for (const url of [
    "https://registry.npmjs.com/@scope/pkg/-/pkg-1.2.3.tgz",
    "https://registry.npmjs.org/@scope/pkg/-/alias-1.2.3.tgz",
    "https://registry.npmjs.org/%40scope%2fpkg/-/pkg-1.2.3.tgz",
  ]) {
    assert.match(
      validateOssCandidates([candidate("pinned", [{ ...canonicalEvidence, url }])])[0] ?? "",
      /canonical registry tarball URL/,
    );
  }
});

test("fixture qualification cannot admit unowned packages or a stable release line", async () => {
  const packageCatalog = JSON.parse(
    await readFile(resolve(repositoryRoot, "architecture/package-catalog.json"), "utf8"),
  ) as {
    readonly packages?: readonly unknown[];
  };
  const expectedPackages = [
    {
      id: "extension.core",
      role: "foundation-component",
      path: "packages/core",
      package_name: "@extension-foundation/core",
      owner_document: "ADR-0016",
    },
    {
      id: "extension.node-artifact",
      role: "integration-adapter",
      path: "packages/node-artifact",
      package_name: "@extension-foundation/node-artifact",
      owner_document: "ADR-0016",
    },
    {
      id: "extension.catalog", role: "foundation-component", path: "packages/catalog",
      package_name: "@extension-foundation/catalog", owner_document: "ADR-0017",
    },
    {
      id: "extension.node-catalog", role: "integration-adapter", path: "packages/node-catalog",
      package_name: "@extension-foundation/node-catalog", owner_document: "ADR-0017",
    },
    {
      id: "extension.artifact-planner", role: "foundation-component", path: "packages/artifact-planner",
      package_name: "@extension-foundation/artifact-planner", owner_document: "ADR-0017",
    },
    {
      id: "extension.host", role: "foundation-component", path: "packages/host",
      package_name: "@extension-foundation/host", owner_document: "ADR-0024",
    },
    {
      id: "extension.kit", role: "foundation-component", path: "packages/kit",
      package_name: "@extension-foundation/kit", owner_document: "ADR-0030",
    },
  ];
  assert.deepEqual(packageCatalog.packages, expectedPackages);
  for (const entry of expectedPackages) {
    const manifest: unknown = JSON.parse(
      await readFile(resolve(repositoryRoot, entry.path, "package.json"), "utf8"),
    );
    // ADR-0020 releases exactly these ordinary libraries on 0.x; the publication gate for
    // stable contracts and SDK packages stays open in the ledger.
    assert.ok(typeof manifest === "object" && manifest !== null && "version" in manifest);
    assert.match(String(manifest.version), /^0\.\d+\.\d+$/u, `${entry.id} must stay on the 0.x line`);
  }
});
