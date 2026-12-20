import assert from "node:assert/strict";
import type { CandidateDescription, CompatibilityPort, PreparationPort } from "live-module-updates";
import { createProjectAuthority } from "./project-authority.js";
import type { ProjectAuthoritySelection } from "./project-contracts.js";
import { createProjectTitleHost, readProjectCleanupReport } from "./project-host.js";
import { createTitleHost, type TitleConsent, type TitleContext, type TitleOutcome, type TitleSelection, type TitleGeneration } from "./title-host.js";

type Owner = ReturnType<typeof createProjectAuthority>;
type Ports = { readonly compatibility: CompatibilityPort;
  readonly preparation: PreparationPort<readonly [string, AbortSignal], readonly string[]> };
export interface TitleLifecycleControls {
  readonly afterGuest: (candidate: CandidateDescription, index: number) => Promise<void>;
  readonly executionRevision: () => string;
}
export interface TitleLifecycleSelection extends ProjectAuthoritySelection {
  readonly consent: TitleSelection;
}

/** Existing LMU project-kit profile only. Actual verified Wasm/GM/RUN ports are mandatory inputs. */
export async function observeTitleHostLifecycle(input: {
  readonly initial: TitleLifecycleSelection;
  readonly replacement: TitleLifecycleSelection;
  readonly rollback: TitleLifecycleSelection;
  readonly makePorts: (owner: Owner, controls: TitleLifecycleControls) => Ports;
  /** Independently owned sibling, sharing only borrowed TEST source data. */
  readonly sibling: (title: string, signal: AbortSignal) => Promise<readonly string[]>;
  readonly expectedInitial: readonly string[];
  readonly expectedReplacement: readonly string[];
  readonly expectedSibling: readonly string[];
  readonly assertBorrowedData: () => Promise<void>;
  /** Required-provider removal must be rejected by actual EF/GM selection before imports. */
  readonly assertRequiredProviderRemoval: () => Promise<void>;
}) {
  assert.notEqual(input.initial.candidate.description.generationId, input.replacement.candidate.description.generationId);
  assert.notEqual(input.initial.candidate.description.generationId, input.rollback.candidate.description.generationId);
  assert.deepEqual(input.rollback.consent.artifacts, input.initial.consent.artifacts);
  const owner = createProjectAuthority(input.initial);
  let selected = input.initial;
  let granted: TitleConsent | undefined;
  let grantRevision = 0;
  let executionRevision = 0;
  let canRead = true;
  let reads = 0;
  const context: TitleContext = Object.freeze({ user: input.initial.consent.user, workspace: input.initial.consent.workspace,
    document: "TEST-lifecycle-document", revision: "1" });
  const displayed: TitleOutcome[] = [];
  let held: { readonly generation: string; readonly entered: () => void; readonly proceed: Promise<void> } | undefined;
  const guestCalls: { readonly generation: string; readonly index: number; readonly afterPublication: boolean }[] = [];
  let publishedReplacement = false;
  const original = input.makePorts(owner, {
    executionRevision: () => String(executionRevision),
    afterGuest: async (candidate, index) => {
      guestCalls.push({ generation: candidate.generationId, index, afterPublication: publishedReplacement });
      const barrier = held;
      if (barrier !== undefined && barrier.generation === candidate.generationId && index === 0) {
        held = undefined;
        barrier.entered();
        await barrier.proceed;
      }
    },
  });
  const open = (initial: ProjectAuthoritySelection) => createProjectTitleHost({ initial, authority: owner.authority,
    compatibility: original.compatibility, preparation: original.preparation });
  let host = open(input.initial);
  let runtime = await host.start();
  const returnedInvocations: { readonly generation: string; readonly value: readonly string[] }[] = [];
  const invoke = async (title: string, signal: AbortSignal) => {
    const result = await runtime.invoke(title, signal);
    if (result.status !== "returned") throw new Error("title-lmu-invocation-refused");
    returnedInvocations.push({ generation: result.generationId, value: result.value });
    return result.value;
  };
  const isActiveCandidate = (candidate: TitleGeneration): boolean => {
    if (candidate.profile !== "cooperative-operation-v1") return false;
    return owner.isActiveCandidate({ generationId: candidate.generationId, closureId: candidate.closureId,
      contract: { id: candidate.contract.id, revision: candidate.contract.revision }, profile: "cooperative-operation-v1" });
  };
  const closeHost = async () => {
    const report = readProjectCleanupReport(await host.close());
    assert.deepEqual({ complete: report.complete, settled: report.settled, debts: report.debts },
      { complete: true, settled: true, debts: [] });
    return report;
  };
  const panel = () => createTitleHost({ current: () => context, selection: () => selected.consent, consent: () => granted,
    authorityRevision: () => String(grantRevision),
    isActiveCandidate, canRead: () => canRead,
    readTitle: () => { reads++; return "[BUG] Empty title"; },
    confirm: preview => { grantRevision++; granted = preview; return true; }, invoke,
    receive: (captured, candidate, outcome) => {
      if (!canRead || granted === undefined || !isActiveCandidate(candidate) || captured.user !== context.user ||
        captured.workspace !== context.workspace || captured.document !== context.document || captured.revision !== context.revision) return false;
      displayed.push(outcome); return true;
    } });
  let ui = panel();
  const signal = () => new AbortController().signal;
  const advance = async (selection: TitleLifecycleSelection, attempt: string) => {
    selected = selection;
    owner.setDesired(selection);
    const update = runtime.startUpdate({ attemptId: attempt, candidate: selection.candidate.description });
    assert.equal(update.status, "started");
    if (update.status !== "started") throw new Error("title-update-not-started");
    assert.equal((await update.handle.firstPublication).status, "committed");
    return update.handle;
  };
  let release: (() => void) | undefined;
  let pending: Promise<TitleOutcome> | undefined;
  try {
    assert.equal(ui.confirm(ui.preview()), true);
    assert.deepEqual(await invoke("[BUG] Empty title", signal()), input.expectedInitial);
    const entered = Promise.withResolvers<void>();
    const proceed = Promise.withResolvers<void>();
    release = () => proceed.resolve();
    held = { generation: input.initial.candidate.description.generationId, entered: () => entered.resolve(), proceed: proceed.promise };
    const staleAButton = ui.button();
    pending = ui.run({ ...staleAButton, ...context });
    await Promise.race([entered.promise, pending.then(() => { throw new Error("title-work-ended-before-barrier"); })]);
    const previousPreview = ui.preview();
    selected = input.replacement;
    assert.equal(ui.confirm(previousPreview), false, "A consent cannot confirm B");
    const beforeConsentReads = reads;
    assert.deepEqual(await ui.run({ ...ui.button(), ...context }), { status: "refused", code: "inactive-generation" });
    assert.equal(reads, beforeConsentReads);
    assert.equal(ui.confirm(ui.preview()), true);
    const update = await advance(input.replacement, "title-A-to-B");
    publishedReplacement = true;
    const readsBeforeOldClick = reads;
    assert.deepEqual(await ui.run(staleAButton), { status: "refused", code: "stale-context" });
    assert.equal(reads, readsBeforeOldClick);
    assert.ok(update.inspect().holds.includes("work"));
    assert.deepEqual(await invoke("[BUG] Empty title", signal()), input.expectedReplacement);
    assert.deepEqual(await input.sibling("[BUG] Empty title", signal()), input.expectedSibling);
    release();
    assert.deepEqual(await pending, { status: "refused", code: "inactive-generation" });
    pending = undefined;
    const returnedA = returnedInvocations.filter(call => call.generation === input.initial.candidate.description.generationId);
    assert.equal(returnedA.length, 2);
    assert.deepEqual(returnedA[1]!.value, input.expectedInitial);
    const continuedA = guestCalls.filter(call => call.generation === input.initial.candidate.description.generationId && call.afterPublication);
    assert.ok(continuedA.some(call => call.index > 0), "A must execute remaining captured guests after B publishes");
    assert.equal(displayed.length, 0, "retired A must never reach the personal renderer");
    assert.equal((await update.completion).publication.status, "committed");
    // Explicit revoke during actual B execution differs from the A→B head change above.
    const revokeEntered = Promise.withResolvers<void>();
    const revokeProceed = Promise.withResolvers<void>();
    release = () => revokeProceed.resolve();
    const guestCountBeforeRevoke = guestCalls.length;
    held = { generation: input.replacement.candidate.description.generationId,
      entered: () => revokeEntered.resolve(), proceed: revokeProceed.promise };
    pending = ui.run({ ...ui.button(), ...context });
    await Promise.race([revokeEntered.promise, pending.then(() => { throw new Error("title-revoke-work-ended-before-barrier"); })]);
    grantRevision++;
    executionRevision++;
    granted = undefined;
    ui.cancel();
    release();
    assert.deepEqual(await pending, { status: "refused", code: "no-consent" });
    pending = undefined;
    assert.equal(guestCalls.slice(guestCountBeforeRevoke).filter(call => call.index > 0).length, 0,
      "revocation prevents the next native guest, while head replacement alone allowed A continuation");
    assert.equal(displayed.length, 0);
    assert.equal(ui.confirm(ui.preview()), true);
    await closeHost();
    ui.close();
    // Reopen on the current authority head and exact B bytes using the same existing owner.
    host = open(input.replacement);
    runtime = await host.start();
    assert.equal(owner.authority.read().head.generationId, input.replacement.candidate.description.generationId);
    ui = panel();
    assert.deepEqual(await invoke("[BUG] Empty title", signal()), input.expectedReplacement);
    grantRevision++;
    executionRevision++;
    granted = undefined;
    const deniedReads = reads;
    assert.deepEqual(await ui.run({ ...ui.button(), ...context }), { status: "refused", code: "no-consent" });
    assert.equal(reads, deniedReads);
    // Rollback restores retained bytes under a NEW generation; it cannot restore revoked grants.
    const rollback = await advance(input.rollback, "title-rollback-new-generation");
    assert.equal((await rollback.completion).publication.status, "committed");
    assert.deepEqual(await ui.run({ ...ui.button(), ...context }), { status: "refused", code: "no-consent" });
    assert.equal(ui.confirm(ui.preview()), true);
    assert.deepEqual(await invoke("[BUG] Empty title", signal()), input.expectedInitial);
    canRead = false;
    assert.deepEqual(await ui.run({ ...ui.button(), ...context }), { status: "refused", code: "no-document-access" });
    canRead = true;
    await input.assertRequiredProviderRemoval();
    executionRevision++;
    owner.setEnabled(false);
    const disabledReads = reads;
    assert.deepEqual(await ui.run({ ...ui.button(), ...context }), { status: "refused", code: "inactive-generation" });
    assert.equal(reads, disabledReads);
    await closeHost();
    const disabledGuestCalls = guestCalls.length;
    const disabledRestart = open(input.rollback);
    await assert.rejects(disabledRestart.start(), { message: "initial-project-incompatible",
      cause: { status: "refused", reason: "stale-title-basis" } });
    assert.equal(guestCalls.length, disabledGuestCalls, "disabled rebootstrap must refuse before any native execution");
    const disabledCleanup = readProjectCleanupReport(await disabledRestart.close());
    assert.deepEqual({ complete: disabledCleanup.complete, settled: disabledCleanup.settled, debts: disabledCleanup.debts },
      { complete: true, settled: true, debts: [] });
    assert.deepEqual(await input.sibling("[BUG] Empty title", signal()), input.expectedSibling);
    await input.assertBorrowedData();
    return { status: "passed", lmu: "actual-project-kit", generations: [input.initial, input.replacement, input.rollback]
      .map(item => item.candidate.description.generationId), heldPredecessor: "paused-between-native-guests-captured-A-cohort-continues", restart: "B",
      rollback: "retained-bytes-new-generation-no-restored-grant", disabled: "refused-before-read", privateDisplays: displayed.length,
      physicalCleanup: "RUN-evidence-required-separately" };
  } finally {
    release?.();
    if (pending !== undefined) await pending;
    ui.close();
    await closeHost();
  }
}
