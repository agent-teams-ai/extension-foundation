import { matchPointContributions } from "@extension-foundation/core";
import { titleRulePoint } from "./chain-contract.js";
import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { constants } from "node:fs";
import { open } from "node:fs/promises";
import { resolve, basename, join, isAbsolute } from "node:path";
import { selectWasmTitleChain, createTitleChainPorts, type ExecuteTitleArtifact, type TitleChainSelection } from "./chain-wasm-consumer.js";
import { createProjectAuthority, sameProjectCandidate } from "./project-authority.js";
import { createProjectTitleHost, readProjectCleanupReport, type ProjectCleanupReport } from "./project-host.js";
import type { NodeArtifactTools, ArtifactRequest } from "@extension-foundation/node-artifact";
import type { TitleAuthoringRequest, TitleAuthoringResult, TitleAuthoringPublication, TitleAuthoringAuthorityFacts, TitleAuthoringApprovalPreview } from "../../tests/fixtures/packaged-artifact/title-authoring-session.js";

export interface TitleAuthoringSessionInput {
  readonly initial: TitleChainSelection;
  readonly tools: NodeArtifactTools;
  readonly stagingRoot: string;
  readonly authorRoot: string;
  readonly snapshotRevision: () => string;
  readonly execute: ExecuteTitleArtifact;
  /** Finite qualification barrier after real preparation; absent in the normal author session. */
  readonly afterPrepare?: (generationId: string) => Promise<void>;
  readonly afterGuest?: (generationId: string, index: number) => Promise<void>;
  /** Trusted TEST publisher only. Receives captured bytes once; reuse same publisher key. */
  readonly publishSource: (captured: TitleAuthoringPublication) => Promise<readonly ArtifactRequest[]>;
}
const digest = (bytes: Uint8Array) => `sha256:${createHash("sha256").update(bytes).digest("hex")}`;

/** Project only the existing authenticated plan; unsupported rows fail closed. */
function projectTitlePlan(selection: TitleChainSelection): TitleAuthoringAuthorityFacts["plan"] {
  const plan = selection.plan;
  if (plan.entries.length < 1 || plan.entries.length > 3 || plan.pointBindings.length > 2 ||
      plan.optional.some(row => row.status === "bound")) throw new Error("unsupported-title-plan-projection");
  const dependencies = plan.entries.map(row => Object.freeze({ publisher: row.publisher, id: row.id,
    version: row.version, target: row.target, digest: row.digest }));
  const bindings = plan.pointBindings.filter(row => row.status === "bound").map(row => {
    const provider = row.provider;
    if (row.requirement.owner.kind !== "plugin" || provider === undefined ||
        !dependencies.some(value => value.id === provider.id && value.publisher === provider.publisher && value.digest === provider.digest)) {
      throw new Error("unsupported-title-plan-projection");
    }
    return Object.freeze({ consumer: row.consumer.id, contributionId: row.requirement.contributionId,
      point: row.requirement.point, revision: row.requirement.revision,
      provider: Object.freeze({ publisher: provider.publisher, id: provider.id, digest: provider.digest }) });
  });
  const pointOmissions = plan.pointBindings.filter(row => row.status === "absent").map(row => {
    if (row.requirement.owner.kind !== "plugin") throw new Error("unsupported-title-plan-projection");
    return Object.freeze({ kind: "point" as const, owner: row.consumer.id, contributionId: row.requirement.contributionId,
      point: row.requirement.point, reason: row.reason });
  });
  const optionalOmissions = plan.optional.filter(row => row.status !== "bound").map(row => Object.freeze({
    kind: "optional" as const, owner: row.owner, capability: row.capability, reason: row.status }));
  const omissions = [...pointOmissions, ...optionalOmissions];
  if (omissions.length > 16) throw new Error("unsupported-title-plan-projection");
  return Object.freeze({ dependencies: Object.freeze(dependencies), bindings: Object.freeze(bindings), omissions: Object.freeze(omissions) });
}

interface TitleAuthoringCommand {
  readonly key: string;
  readonly result: Promise<TitleAuthoringResult>;
  receipt?: TitleAuthoringResult;
  publicationGuard?: { readonly snapshotRevision: string; invalidated: boolean };
}

/** Feature-local TEST adapter. Selection, publication and lifecycle remain with existing owners. */
export async function createTitleAuthoringSession(input: TitleAuthoringSessionInput) {
  if (process.platform !== "linux") throw new Error("unsupported-author-directory-profile");
  // Trusted Host setup pins this directory before publishing the endpoint. Nested paths are unsupported.
  const authorRootPath = resolve(input.authorRoot);
  const directory = await open(authorRootPath, constants.O_RDONLY | constants.O_DIRECTORY | constants.O_NOFOLLOW);
  let directoryOpen = true;
  let activeCaptures = 0;
  let capturesDrained: (() => void) | undefined;
  let directoryClose: Promise<void> | undefined;
  try {
  if (!(await directory.stat()).isDirectory()) throw new Error("invalid-author-directory");
  const owner = createProjectAuthority(input.initial);
  const selections = [input.initial];
  const ports = (authority: ReturnType<typeof createProjectAuthority>) => {
    const afterGuest = input.afterGuest;
    const base = createTitleChainPorts(
    description => selections.find(value => sameProjectCandidate(value.candidate.description, description)),
    { isCurrent: authority.isCurrent, mayInvoke: (candidate, signal) => !signal.aborted && authority.isActiveCandidate(candidate),
      executionRevision: () => "TEST/authoring-execution-1", mayContinue: (_candidate, signal) => !signal.aborted }, input.execute,
      afterGuest === undefined ? {} : { afterGuest: (candidate, index) => afterGuest(candidate.generationId, index) });
    return { compatibility: base.compatibility, preparation: { open: (context: Parameters<typeof base.preparation.open>[0]) => {
      const custody = base.preparation.open(context);
      return { prepare: async () => { const prepared = await custody.prepare(); await input.afterPrepare?.(context.request.candidate.generationId); return prepared; },
        close: custody.close.bind(custody) };
    } } };
  };
  const authority: typeof owner.authority = Object.freeze({
    read: owner.authority.read,
    lookup: owner.authority.lookup,
    publish: (request: Parameters<typeof owner.authority.publish>[0]) => {
      // Original publication receipts remain immutable even after catalog freshness changes.
      if (owner.authority.lookup(request).status === "known") return owner.authority.publish(request);
      const guard = commands.get("update:" + request.attemptId)?.publicationGuard;
      if (closed || guard === undefined || guard.snapshotRevision !== input.snapshotRevision()) {
        approval = undefined;
        if (guard === undefined || !guard.invalidated) owner.invalidateBasis();
        if (guard !== undefined) guard.invalidated = true;
      }
      return owner.authority.publish(request);
    },
  });
  const host = createProjectTitleHost({ initial: input.initial, authority, ...ports(owner) });
  const trials: ReturnType<typeof createProjectTitleHost>[] = [];
  let captured: { readonly source: string; readonly digest: string; readonly metadata: string; readonly metadataDigest: string } | undefined;
  let candidate: Promise<TitleChainSelection> | undefined;
  let preparationInvalidated = false;
  let preparedSelection: TitleChainSelection | undefined;
  let preparedSnapshot: string | undefined;
  let approval: { readonly attemptId: string; readonly preview: TitleAuthoringApprovalPreview } | undefined;
  // Bounded transport replay only; LMU remains sole attempt/head owner.
  const commands = new Map<string, TitleAuthoringCommand>();
  const activeCommands = new Set<Promise<TitleAuthoringResult>>();
  let closed = false;
  const scope = input.initial.installation.scope;
  const captureFile = async (path: string, kind: "source" | "metadata", limit: number) => {
    const leaf = basename(path);
    if (leaf === "." || leaf === ".." || leaf.length === 0 || leaf.length > 255 || leaf.includes("\0") ||
        (isAbsolute(path) ? path !== join(authorRootPath, leaf) : path !== leaf)) {
      return { ok: false as const, reason: kind + "-outside-test-project" };
    }
    if (closed || !directoryOpen) return { ok: false as const, reason: "session-closed" };
    activeCaptures++;
    try {
      const file = await open(`/proc/self/fd/${directory.fd}/${leaf}`, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
      try {
        const before = await file.stat();
        if (!before.isFile() || before.nlink !== 1) return { ok: false as const, reason: kind + "-not-regular" };
        if (before.size < 1 || before.size > limit) return { ok: false as const, reason: kind + "-budget" };
        const buffer = new Uint8Array(limit + 1);
        const read = await file.read(buffer, 0, buffer.byteLength, 0);
        const after = await file.stat();
        if (read.bytesRead !== before.size || before.dev !== after.dev || before.ino !== after.ino || before.nlink !== after.nlink ||
            before.size !== after.size || before.mtimeMs !== after.mtimeMs || before.ctimeMs !== after.ctimeMs) {
          return { ok: false as const, reason: kind + "-changed" };
        }
        return { ok: true as const, bytes: buffer.slice(0, read.bytesRead) };
      } finally { await file.close(); }
    } catch (cause) {
      if (cause !== null && typeof cause === "object" && "code" in cause && cause.code === "ELOOP") return { ok: false as const, reason: kind + "-outside-test-project" };
      throw cause;
    } finally { activeCaptures--; if (activeCaptures === 0) capturesDrained?.(); }
  };
  const closeDirectory = () => directoryClose ??= (async () => {
    if (activeCaptures !== 0) await new Promise<void>(resolve => { capturesDrained = resolve; });
    await directory.close(); directoryOpen = false;
  })();

  const refuse = (request: TitleAuthoringRequest, reason: string): TitleAuthoringResult => Object.freeze({
    status: "refused", scope: request.scope, snapshotRevision: request.snapshotRevision, operationId: request.operationId, reason });
  const current = (request: TitleAuthoringRequest) => !closed && request.scope === scope && request.snapshotRevision === input.snapshotRevision();
  const preparedPreview = (): TitleAuthoringApprovalPreview | undefined => {
    if (closed || preparedSelection === undefined || captured === undefined || preparedSnapshot === undefined || preparedSnapshot !== input.snapshotRevision()) return undefined;
    const current = owner.authority.read();
    const description = preparedSelection.candidate.description;
    const trial = [...commands.entries()].reverse().find(([key]) => key.startsWith("try:"))?.[1].receipt;
    return Object.freeze({ profile: "TEST/title-authoring", scope, snapshotRevision: preparedSnapshot,
      sourceDigest: captured.digest, metadataDigest: captured.metadataDigest,
      artifactDigests: Object.freeze(preparedSelection.plan.entries.map(row => row.digest)),
      planDigest: digest(new TextEncoder().encode(preparedSelection.plan.canonical)),
      configurationRevision: preparedSelection.configuration.configurationRevision, plan: projectTitlePlan(preparedSelection),
      cases: trial?.status === "tried" ? trial.facts?.cases ?? [] : [],
      candidate: Object.freeze({ ...description, contract: Object.freeze({ ...description.contract }) }),
      owner: Object.freeze({ domainId: current.domainId, basis: current.basis, head: Object.freeze({ ...current.head }) }) });
  };
  const preparedProofReason = (preview: TitleAuthoringApprovalPreview): "preview-required" | "successful-trial-required" | undefined => {
    const matches = (receipt: TitleAuthoringResult) => receipt.scope === preview.scope && receipt.snapshotRevision === preview.snapshotRevision &&
      receipt.sourceDigest === preview.sourceDigest && JSON.stringify(receipt.artifactDigests) === JSON.stringify(preview.artifactDigests) &&
      receipt.facts?.profile === preview.profile && receipt.facts.complete && receipt.facts.fresh;
    const receipts = [...commands.values()].flatMap(command => command.receipt === undefined ? [] : [command.receipt]);
    const trial = [...commands.entries()].reverse().find(([key]) => key.startsWith("try:"))?.[1].receipt;
    if (!receipts.some(receipt => receipt.status === "previewed" && matches(receipt))) return "preview-required";
    if (trial?.status !== "tried" || !matches(trial) || trial.facts?.cleanup !== "complete" || trial.facts.cases?.length !== 3) return "successful-trial-required";
    return undefined;
  };
  const perform = async (request: TitleAuthoringRequest): Promise<TitleAuthoringResult> => {
    if (request.scope !== scope) return refuse(request, "scope-denied");
    if (preparationInvalidated) return refuse(request, "preparation-invalidated");
    if (!current(request)) return refuse(request, closed ? "session-closed" : request.scope !== scope ? "scope-denied" : "stale-snapshot");
    const sourceCapture = await captureFile(request.sourcePath, "source", 4096);
    if (!sourceCapture.ok) return refuse(request, sourceCapture.reason);
    const bytes = sourceCapture.bytes;
    let source: string;
    try { source = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes); }
    catch { approval = undefined; return refuse(request, "invalid-source-encoding"); }
    const sourceDigest = digest(bytes);
    if (captured !== undefined && captured.digest !== sourceDigest) { approval = undefined; return refuse(request, "candidate-bytes-changed"); }
    if (!current(request)) return refuse(request, "stale-snapshot");
    const metadataCapture = await captureFile(request.metadataPath, "metadata", 65536);
    if (!metadataCapture.ok) return refuse(request, metadataCapture.reason);
    if (!current(request)) return refuse(request, closed ? "session-closed" : "stale-snapshot");
    let metadataText: string;
    try { metadataText = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(metadataCapture.bytes); }
    catch { approval = undefined; return refuse(request, "invalid-metadata-encoding"); }
    const metadataDigest = digest(metadataCapture.bytes);
    let declaration: unknown;
    try { declaration = JSON.parse(metadataText); }
    catch { approval = undefined; return refuse(request, "invalid-metadata"); }
    if (captured !== undefined && captured.metadataDigest !== metadataDigest) approval = undefined;
    const admission = matchPointContributions(declaration, [titleRulePoint]);
    if (!admission.ok || admission.selected.length !== 1 || admission.omitted.length !== 0 ||
        admission.selected[0]?.id !== "test/bug-component" || admission.selected[0]?.required !== true) return refuse(request, "invalid-metadata");
    if (captured !== undefined && captured.metadataDigest !== metadataDigest) { approval = undefined; return refuse(request, "candidate-bytes-changed"); }
    captured ??= Object.freeze({ source, digest: sourceDigest, metadata: metadataText, metadataDigest });
    if (candidate === undefined && request.action !== "prepare") return refuse(request, "candidate-not-prepared");
    candidate ??= (async () => {
      const artifacts = await input.publishSource(Object.freeze({ ...captured!, operationId: request.operationId, scope, snapshotRevision: request.snapshotRevision }));
      if (!current(request)) throw new Error("stale-snapshot");
      const selected = await selectWasmTitleChain({ basis: input.initial, generationId: "TEST/author-" + digest(new TextEncoder().encode(sourceDigest + "\n" + metadataDigest)).slice(7),
        tools: input.tools, stagingRoot: input.stagingRoot, artifacts,
        currentBasis: () => current(request) ? input.initial.basisId : "TEST/stale", includeBuiltin: true });
      selections.push(selected);
      return selected;
    })().catch(cause => { preparationInvalidated = true; approval = undefined; throw cause; });
    const selected = await candidate;
    const selectedRule = selected.selected.find(value => value.release.id === "test.rule");
    if (selectedRule === undefined || !isDeepStrictEqual(declaration, selectedRule.declarations) ||
        digest(selectedRule.artifact.readAsset("data/contributions.json")) !== metadataDigest) {
      preparationInvalidated = true; approval = undefined; return refuse(request, "published-metadata-mismatch");
    }
    if (!current(request)) return refuse(request, "stale-snapshot");
    if (preparedSnapshot !== undefined && preparedSnapshot !== request.snapshotRevision) { approval = undefined; return refuse(request, "stale-snapshot"); }
    preparedSelection = selected;
    preparedSnapshot ??= request.snapshotRevision;
    const base = { scope, snapshotRevision: request.snapshotRevision, operationId: request.operationId, sourceDigest,
      artifactDigests: Object.freeze(selected.plan.entries.map(value => value.digest)) };
    if (request.action === "prepare") return Object.freeze({ ...base, status: "prepared", facts: Object.freeze({ profile: "TEST/title-authoring", complete: true, fresh: true }) });
    if (request.action === "preview") return Object.freeze({ ...base, status: "previewed", facts: Object.freeze({
      profile: "TEST/title-authoring", complete: true, fresh: true, installation: "not-applied", nativeExecution: false,
    }) });
    if (request.action === "try") {
      approval = undefined;
      const trialOwner = createProjectAuthority(selected);
      const trial = createProjectTitleHost({ initial: selected, authority: trialOwner.authority, ...ports(trialOwner) });
      trials.push(trial);
      const outcomes: { id: "with-component" | "missing-component" | "ordinary"; outcome: "fits" | "remark" }[] = [];
      let cleanup: ProjectCleanupReport;
      let refusal: string | undefined;
      try {
        const runtime = await trial.start();
        for (const [id, title] of [["with-component", "[BUG] (UI) Empty title"], ["missing-component", "[BUG] Empty title"], ["ordinary", "Empty title"]] as const) {
          if (!current(request)) { refusal = "stale-snapshot"; break; }
          const result = await runtime.invoke(title, new AbortController().signal);
          if (result.status !== "returned") { refusal = "execution-refused"; break; }
          outcomes.push({ id, outcome: result.value.length === 0 ? "fits" : "remark" });
        }
      } finally {
        try { cleanup = readProjectCleanupReport(await trial.close()); }
        catch { throw Object.assign(new Error("TEST title cleanup unknown"), { reason: "cleanup-unknown" }); }
        if (!cleanup.complete || !cleanup.settled || cleanup.debts.length !== 0) {
          throw Object.assign(new Error("TEST title cleanup unknown"), { reason: "cleanup-unknown" });
        }
      }
      if (refusal !== undefined) return refuse(request, refusal);
      return Object.freeze({ ...base, status: "tried", facts: Object.freeze({ profile: "TEST/title-authoring", cases: Object.freeze(outcomes.map(outcome => Object.freeze(outcome))),
        cleanup: "complete", complete: true, fresh: current(request) }) });
    }
    const unresolvedUpdate = [...commands.entries()].some(([key, command]) => key.startsWith("update:") &&
      key !== "update:" + request.operationId && (command.receipt === undefined || command.receipt.status === "unknown"));
    if (unresolvedUpdate) { approval = undefined; return refuse(request, "original-operation-unresolved"); }
    const proofPreview = preparedPreview();
    if (proofPreview === undefined) return refuse(request, "stale-snapshot");
    const proofReason = preparedProofReason(proofPreview);
    if (proofReason !== undefined) return refuse(request, proofReason);
    if (approval === undefined || approval.attemptId !== request.operationId) return refuse(request, "owner-confirmation-required");
    const runtime = await host.start();
    if (!current(request)) return refuse(request, "stale-snapshot");
    const livePreview = preparedPreview();
    const confirmed = approval;
    approval = undefined;
    if (livePreview === undefined || confirmed === undefined || confirmed.attemptId !== request.operationId ||
        !isDeepStrictEqual(confirmed.preview, livePreview) || preparedProofReason(livePreview) !== undefined) return refuse(request, "owner-confirmation-required");
    const command = commands.get("update:" + request.operationId);
    if (command === undefined) throw new Error("missing-title-update-command");
    const publicationGuard = { snapshotRevision: confirmed.preview.snapshotRevision, invalidated: false };
    command.publicationGuard = publicationGuard;
    // No suspension separates approval revalidation, guard capture and LMU's synchronous baseline capture.
    const started = runtime.startUpdate({ attemptId: request.operationId, candidate: selected.candidate.description });
    if (started.status !== "started") return refuse(request, "update-refused");
    const completed = await started.handle.completion;
    const publication: string = completed.publication.status;
    const publicationFact = publication === "committed" ? "committed" : publication === "rejected" ? "rejected" : publication === "refused" ? "refused" : "unknown";
    return Object.freeze({ ...base, status: publicationFact === "committed" ? "updated" : publicationFact === "unknown" ? "unknown" : "refused",
      ...(publicationFact === "unknown" ? { reason: "unknown-outcome" } : publicationGuard.invalidated ? { reason: "stale-snapshot" } : {}),
      facts: Object.freeze({ profile: "TEST/title-authoring", publication: publicationFact,
        generationId: owner.authority.read().head.generationId, complete: true, fresh: current(request) }) });
  };
  return Object.freeze({
    coordinate: (request: TitleAuthoringRequest): Promise<TitleAuthoringResult> => {
      if (!["prepare", "preview", "try", "update"].includes(request.action) || !/^[A-Za-z0-9/_-]{1,96}$/u.test(request.operationId)) return Promise.resolve(refuse(request, "invalid-request"));
      const key = JSON.stringify([request.action, request.scope, request.snapshotRevision, request.sourcePath, request.metadataPath]);
      const commandId = request.action + ":" + request.operationId;
      const previous = commands.get(commandId);
      if (previous !== undefined) return previous.key === key ? previous.result : Promise.resolve(refuse(request, "operation-payload-mismatch"));
      if (closed) return Promise.resolve(refuse(request, "session-closed"));
      if (commands.size >= 16) return Promise.resolve(refuse(request, "command-budget"));
      const result = perform(Object.freeze({ ...request })).catch(cause => {
        if (request.action === "update") approval = undefined;
        if (cause !== null && typeof cause === "object" && "reason" in cause && cause.reason === "cleanup-unknown") return refuse(request, "cleanup-unknown");
        if (cause instanceof Error && cause.message === "stale-snapshot") return refuse(request, "stale-snapshot");
        // A lost publication/update response is not evidence that the original effect failed.
        return Object.freeze({ status: "unknown" as const, scope: request.scope, snapshotRevision: request.snapshotRevision,
          operationId: request.operationId, reason: "unknown-outcome" });
      });
      const command: TitleAuthoringCommand = { key, result };
      commands.set(commandId, command);
      activeCommands.add(result);
      void result.then(() => activeCommands.delete(result), () => activeCommands.delete(result));
      void result.then(receipt => { command.receipt = receipt; });
      return result;
    },
    ownerPrepared: () => {
      const preview = preparedPreview();
      return preview === undefined ? Object.freeze({ status: "refused" as const, reason: "candidate-not-prepared" }) : Object.freeze({ status: "known" as const, preview });
    },
    approvePrepared: (attemptId: string, supplied: unknown) => {
      approval = undefined;
      const preview = preparedPreview();
      if (!/^[A-Za-z0-9/_-]{1,96}$/u.test(attemptId) || preview === undefined || !isDeepStrictEqual(supplied, preview) || preparedProofReason(preview) !== undefined ||
          [...commands.entries()].some(([key, command]) => key.startsWith("update:") && (command.receipt === undefined || command.receipt.status === "unknown"))) {
        return Object.freeze({ status: "refused" as const, reason: "owner-confirmation-stale" });
      }
      approval = Object.freeze({ attemptId, preview });
      return Object.freeze({ status: "approved" as const, attemptId, generationId: preview.candidate.generationId });
    },
    inspectOperation: (action: string, operationId: string, requestedScope: string) => {
      if (requestedScope !== scope) return Object.freeze({ status: "refused", reason: "scope-denied" });
      const command = commands.get(action + ":" + operationId);
      return command === undefined ? Object.freeze({ status: "unknown" }) : command.receipt === undefined
        ? Object.freeze({ status: "pending" }) : Object.freeze({ status: "known", receipt: command.receipt });
    },
    invokeActive: async (expectedGenerationId: string, title: string, signal: AbortSignal) => {
      if (closed || signal.aborted) throw new Error("authoring-session-closed-or-cancelled");
      const runtime = await host.start();
      if (closed || signal.aborted || owner.authority.read().head.generationId !== expectedGenerationId) throw new Error("stale-generation");
      return runtime.invoke(title, signal);
    },
    readActualHead: () => {
      const head = owner.authority.read().head;
      const selected = selections.find(value => value.candidate.description.generationId === head.generationId);
      if (selected === undefined) throw new Error("unselected-owner-head");
      return Object.freeze({ head: Object.freeze({ ...head }), candidate: selected.candidate.description, artifacts: Object.freeze(selected.plan.entries.map(value => value.digest)), configurationRevision: selected.configuration.configurationRevision, plan: projectTitlePlan(selected) });
    },
    inspect: () => Object.freeze({ profile: "TEST/title-authoring", scope, snapshotRevision: input.snapshotRevision(),
      generationId: owner.authority.read().head.generationId, closed, preparationInvalidated, authorDirectory: directoryOpen ? "open" : "closed", activeCaptures }),
    close: async () => {
      closed = true;
      approval = undefined;
      await Promise.allSettled([...activeCommands]);
      const results = await Promise.allSettled([Promise.resolve().then(() => host.close()), ...trials.map(trial => Promise.resolve().then(() => trial.close()))]);
      const reports: { readonly owner: string; readonly complete: boolean; readonly settled: boolean; readonly debts: readonly unknown[];
        readonly projection: ProjectCleanupReport | undefined; readonly rejection: unknown }[] = results.map((result, index) => {
        const owner = index === 0 ? "active" : "trial/" + index;
        if (result.status === "fulfilled") {
          const projection = readProjectCleanupReport(result.value);
          return Object.freeze({ owner, complete: projection.complete, settled: projection.settled, debts: projection.debts,
            projection, rejection: undefined });
        }
        return Object.freeze({ owner, complete: false, settled: false,
          debts: Object.freeze([{ code: "TEST/title-authoring-close-rejected", owner }]), projection: undefined, rejection: result.reason });
      });
      const directoryResult = await Promise.allSettled([closeDirectory()]);
      const directoryFailure = directoryResult[0]?.status === "rejected" ? directoryResult[0].reason : undefined;
      return Object.freeze({ complete: reports.every(report => report.complete) && !directoryOpen,
        settled: reports.every(report => report.settled) && !directoryOpen,
        debts: Object.freeze([...reports.flatMap(report => report.debts), ...(directoryOpen ? [{ code: "TEST/author-directory-close-failed" }] : [])]),
        reports: Object.freeze([...reports, { owner: "author-directory", status: directoryOpen ? "close-failed" : "closed", rejection: directoryFailure }]) });
    },
  });
  } catch (cause) {
    try { await directory.close(); } catch (cleanup) { throw new AggregateError([cause, cleanup], "author-directory-construction-failed"); }
    throw cause;
  }
}
