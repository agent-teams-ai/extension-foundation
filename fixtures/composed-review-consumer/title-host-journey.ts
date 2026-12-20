import assert from "node:assert/strict";
import { createTitleHost, type TitleConsent, type TitleContext, type TitleHostPorts, type TitleOutcome, type TitleSelection } from "./title-host.js";

/** Actual admitted LMU/RUN call supplied by the existing composed qualification, never a fake result oracle. */
export async function observeTitleHostJourney(input: {
  readonly selection: () => TitleSelection;
  readonly isActiveCandidate: TitleHostPorts["isActiveCandidate"];
  readonly invoke: TitleHostPorts["invoke"];
}) {
  const selected = input.selection();
  let context: TitleContext = Object.freeze({ user: selected.user, workspace: selected.workspace, document: "TEST-document-1", revision: "1" });
  let consent: TitleConsent | undefined;
  let allowed = true;
  let title = "[BUG] (UI) Empty title";
  let reads = 0;
  let authorityRevision = 0;
  const panel: TitleOutcome[] = [];
  // Emulated actor/document/consent inputs. Existing project owner still owns generation/publication.
  const ports: TitleHostPorts = {
    current: () => context, selection: input.selection, consent: () => consent, authorityRevision: () => String(authorityRevision),
    isActiveCandidate: input.isActiveCandidate,
    canRead: () => allowed,
    readTitle: () => { reads++; return title; },
    confirm: preview => { authorityRevision++; consent = preview; return true; },
    invoke: input.invoke,
    receive: (captured, candidate, outcome) => {
      // The receiver's independent current check and synchronous display effect.
      if (!allowed || consent === undefined || captured.user !== context.user || captured.workspace !== context.workspace ||
        captured.document !== context.document || captured.revision !== context.revision || !input.isActiveCandidate(candidate)) return false;
      panel.push(outcome);
      return true;
    },
  };
  const host = createTitleHost(ports);
  try {
    assert.deepEqual(await host.run({ ...host.button(), ...context }), { status: "refused", code: "no-consent" });
    assert.equal(reads, 0);
    const preview = host.preview();
    assert.equal(JSON.stringify(preview).includes("Empty title"), false);
    assert.equal(host.confirm({ ...preview, artifacts: [...preview.artifacts, "TEST-substituted-artifact"] }), false);
    assert.equal(host.confirm({ ...preview, policyRevision: "TEST-stale-policy" }), false);
    context = { ...context, user: "TEST-other-user" };
    assert.equal(host.confirm(preview), false);
    assert.deepEqual(await host.run({ ...host.button(), ...context }), { status: "refused", code: "no-consent" });
    context = { ...context, user: selected.user };
    assert.equal(host.confirm(preview), true);
    assert.deepEqual(await host.run({ ...host.button(), ...context }), { status: "fits" });
    title = "[BUG] Empty title";
    const remark = await host.run({ ...host.button(), ...context });
    assert.equal(remark.status, "remark");
    if (remark.status === "remark") assert.equal(remark.text, "BUG title needs a component");
    title = "Empty title";
    assert.deepEqual(await host.run({ ...host.button(), ...context }), { status: "fits" });
    const oldButton = { ...host.button(), ...context };
    context = { ...context, document: "TEST-document-2" };
    const before = reads;
    assert.deepEqual(await host.run(oldButton), { status: "refused", code: "stale-context" });
    assert.equal(reads, before);
    allowed = false;
    assert.deepEqual(await host.run({ ...host.button(), ...context }), { status: "refused", code: "no-document-access" });
    assert.equal(reads, before);
    allowed = true;
    context = { ...context, workspace: "TEST-other-workspace" };
    assert.deepEqual(await host.run({ ...host.button(), ...context }), { status: "refused", code: "no-consent" });
    assert.equal(reads, before);
    context = { ...context, workspace: selected.workspace };
    consent = undefined;
    assert.deepEqual(await host.run({ ...host.button(), ...context }), { status: "refused", code: "no-consent" });
    // Reopening a panel cannot recreate the owner's revoked consent.
    const reopened = createTitleHost(ports);
    try { assert.deepEqual(await reopened.run({ ...reopened.button(), ...context }), { status: "refused", code: "no-consent" }); }
    finally { reopened.close(); }
    assert.equal(panel.length, 3);
    const ownerTransitions = await observePersonalOwnerFacts(input);
    return Object.freeze({ status: "passed", actualInvocations: 3 + ownerTransitions.actualInvocations, privateDisplays: panel.length,
      ownerTransitions,
      refusalsBeforeRead: ["no-consent", "stale-context", "no-document-access", "other-workspace", "reopen-after-revoke"] });
  } finally { host.close(); }
}

/** Deterministic TEST-only scheduler around real RUN results; gates delay delivery, never invent outcomes. */
export async function observeTitleHostRaces(input: {
  readonly selection: () => TitleSelection;
  readonly isActiveCandidate: TitleHostPorts["isActiveCandidate"];
  readonly invoke: TitleHostPorts["invoke"];
}) {
  const selection = input.selection();
  let context: TitleContext = { user: selection.user, workspace: selection.workspace, document: "TEST-race-document", revision: "1" };
  let consent: TitleConsent | undefined = selection;
  let reads = 0;
  let authorityRevision = 0;
  const rendered: TitleOutcome[] = [];
  let gate: { readonly ready: Promise<void>; readonly release: () => void; readonly reached: () => void } | undefined;
  const ports: TitleHostPorts = {
    current: () => context, selection: input.selection, consent: () => consent, authorityRevision: () => String(authorityRevision), isActiveCandidate: input.isActiveCandidate,
    canRead: () => true, readTitle: () => { reads++; return "[BUG] Empty title"; }, confirm: () => false,
    invoke: async (title, signal) => {
      const held = gate;
      gate = undefined;
      const result = await input.invoke(title, signal);
      if (held !== undefined) { held.reached(); await held.ready; }
      return result;
    },
    receive: (captured, candidate, outcome) => {
      if (consent === undefined || captured.user !== context.user || captured.workspace !== context.workspace ||
        captured.document !== context.document || captured.revision !== context.revision || !input.isActiveCandidate(candidate)) return false;
      rendered.push(outcome); return true;
    },
  };
  const host = createTitleHost(ports);
  const releases = new Set<() => void>();
  const hold = () => {
    const delivery = Promise.withResolvers<void>();
    const reached = Promise.withResolvers<void>();
    const release = () => { delivery.resolve(); releases.delete(release); };
    releases.add(release);
    gate = { ready: delivery.promise, release, reached: () => reached.resolve() };
    return { reached: reached.promise, release };
  };
  const reached = (gate: Promise<void>, result: Promise<TitleOutcome>) => Promise.race([gate,
    result.then(() => { throw new Error("title-native-work-ended-before-delivery-barrier"); })]);
  try {
    const firstGate = hold();
    const first = host.run({ ...host.button(), ...context });
    await reached(firstGate.reached, first);
    const second = await host.run({ ...host.button(), ...context });
    assert.equal(second.status, "remark");
    assert.equal(rendered.length, 1);
    firstGate.release();
    assert.deepEqual(await first, { status: "error", code: "cancelled" });
    assert.equal(rendered.length, 1);
    for (const change of ["user", "workspace", "document", "revision", "revoke", "regrant", "actorABA"] as const) {
      const held = hold();
      const pending = host.run({ ...host.button(), ...context });
      await reached(held.reached, pending);
      const previous = context;
      if (change === "revoke") { authorityRevision++; consent = undefined; }
      else if (change === "regrant") { authorityRevision += 2; consent = selection; }
      else if (change === "actorABA") { const original = context; context = { ...context, user: "TEST-temporary-actor" }; authorityRevision++; context = original; authorityRevision++; }
      else context = { ...context, [change]: `TEST-changed-${change}` };
      held.release();
      const result = await pending;
      assert.equal(result.status, "refused");
      assert.equal(rendered.length, 1);
      context = previous;
      consent = selection;
    }
    const cancelledGate = hold();
    const cancelled = host.run({ ...host.button(), ...context });
    await reached(cancelledGate.reached, cancelled);
    host.cancel();
    cancelledGate.release();
    assert.deepEqual(await cancelled, { status: "error", code: "cancelled" });
    assert.equal(rendered.length, 1);
    const budgetFirstGate = hold();
    const budgetFirst = host.run({ ...host.button(), ...context });
    await reached(budgetFirstGate.reached, budgetFirst);
    const budgetSecondGate = hold();
    const budgetSecond = host.run({ ...host.button(), ...context });
    await reached(budgetSecondGate.reached, budgetSecond);
    const readsBeforeBudget = reads;
    assert.deepEqual(await host.run({ ...host.button(), ...context }), { status: "refused", code: "budget" });
    assert.equal(reads, readsBeforeBudget);
    budgetFirstGate.release();
    assert.deepEqual(await budgetFirst, { status: "error", code: "cancelled" });
    budgetSecondGate.release();
    assert.equal((await budgetSecond).status, "remark");
    assert.equal(rendered.length, 2);
    return { status: "passed", actualInvocations: reads, privateDisplays: rendered.length,
      budget: "refused-before-read", cancellation: "suppressed-before-render",
      suppressed: ["older-run", "changed-user", "changed-workspace", "changed-document", "changed-revision", "revoked-consent", "revoked-and-regranted-consent", "actor-ABA"],
      physicalCleanup: "owned-and-observed-by-RUN-not-proven-by-delivery-gates" };
  } finally { for (const release of releases) release(); host.close(); }
}

/** TEST owner inputs; successful controls use the actual qualified operation. */
async function observePersonalOwnerFacts(input: {
  readonly selection: () => TitleSelection; readonly isActiveCandidate: TitleHostPorts["isActiveCandidate"]; readonly invoke: TitleHostPorts["invoke"];
}) {
  const initial = input.selection();
  let desired = initial;
  let consent: TitleConsent | undefined;
  let suspended = false, installed = true, epoch = 0, reads = 0;
  const owner: { hidden: boolean; settings: { readonly configurationRevision: string; readonly preference: string }; displays: number } = { hidden: false, settings: Object.freeze({ configurationRevision: initial.configurationRevision, preference: "TEST-saved-setting" }), displays: 0 };
  const savedSettings = owner.settings;
  const context: TitleContext = { user: initial.user, workspace: initial.workspace, document: "TEST-owner-document", revision: "1" };
  const host = createTitleHost({ current: () => context, selection: () => ({ ...desired, configurationRevision: owner.settings.configurationRevision }), consent: () => consent, authorityRevision: () => String(epoch),
    isActiveCandidate: candidate => installed && !suspended && input.isActiveCandidate(candidate), canRead: () => true,
    readTitle: () => { reads++; return "Empty title"; }, invoke: input.invoke,
    confirm: preview => { consent = preview; epoch++; return true; },
    receive: (_context, candidate) => {
      if (owner.hidden || !installed || suspended || consent === undefined || !input.isActiveCandidate(candidate)) return false;
      owner.displays++; return true;
    } });
  try {
    assert.equal(host.confirm(host.preview()), true);
    const confirmed = host.preview();
    const oldConsent = consent;
    owner.hidden = true;
    assert.equal(consent, oldConsent, "visibility is not a grant mutation");
    assert.deepEqual(await host.run(host.button()), { status: "refused", code: "stale-context" });
    assert.equal(owner.displays, 0, "hidden owner receiver must not display the actual native result");
    assert.equal(consent, oldConsent);
    owner.hidden = false;
    suspended = true; epoch++;
    const beforeSuspend = reads;
    assert.deepEqual(await host.run(host.button()), { status: "refused", code: "inactive-generation" });
    assert.equal(reads, beforeSuspend);
    consent = undefined; epoch++;
    suspended = false; epoch++;
    assert.deepEqual(await host.run(host.button()), { status: "refused", code: "no-consent" });
    assert.equal(reads, beforeSuspend, "administrative lift never recreates user consent");
    assert.equal(host.confirm(host.preview()), true);
    assert.deepEqual(await host.run(host.button()), { status: "fits" });
    assert.equal(owner.displays, 1, "visible owner receiver displays an actual useful result");
    assert.equal(owner.settings, savedSettings, "administrative changes preserve owner settings");
    const conditionRefusals: string[] = [];
    for (const condition of ["bytes", "dependency", "audience", "field", "recipient", "trigger", "limit", "profile", "destination"] as const) {
      desired = condition === "bytes" || condition === "dependency"
        ? { ...initial, artifacts: [...initial.artifacts, "TEST-changed-" + condition] }
        : { ...initial, policyRevision: "TEST-changed-" + condition };
      const beforeChange = reads;
      assert.equal(host.confirm(confirmed), false);
      assert.deepEqual(await host.run(host.button()), { status: "refused", code: "no-consent" });
      assert.equal(reads, beforeChange);
      if (condition !== "bytes" && condition !== "dependency") {
        const unsupported = { ...desired };
        Reflect.set(unsupported, "permission", "TEST/unsupported/" + condition);
        desired = unsupported;
        assert.equal(host.confirm(host.preview()), false, "unsupported expansion cannot be consented into this profile");
        assert.deepEqual(await host.run(host.button()), { status: "refused", code: "no-consent" });
        assert.equal(reads, beforeChange);
      }
      conditionRefusals.push(condition);
    }
    const changedPlan = "sha256:" + "f".repeat(64);
    desired = { ...initial, planId: changedPlan, candidate: { ...initial.candidate, closureId: changedPlan } };
    const beforePlanChange = reads;
    assert.deepEqual(desired.artifacts, initial.artifacts);
    assert.equal(host.confirm(confirmed), false, "same bytes cannot reuse confirmation for another plan closure");
    assert.deepEqual(await host.run(host.button()), { status: "refused", code: "inactive-generation" });
    assert.equal(reads, beforePlanChange);
    desired = initial;
    owner.settings = Object.freeze({ ...owner.settings, configurationRevision: "TEST-changed-settings" });
    const beforeSettings = reads;
    assert.deepEqual(await host.run(host.button()), { status: "refused", code: "no-consent" });
    assert.equal(reads, beforeSettings);
    owner.settings = savedSettings;
    assert.equal(owner.settings.preference, "TEST-saved-setting");
    desired = initial;
    const removedButton = host.button();
    installed = false; epoch++;
    assert.deepEqual(await host.run(removedButton), { status: "refused", code: "inactive-generation" });
    consent = undefined; epoch++;
    desired = { ...initial, installation: initial.installation + "/reinstalled" };
    owner.settings = Object.freeze({ configurationRevision: initial.configurationRevision + "/reinstalled", preference: "TEST-default-setting" });
    installed = true;
    assert.deepEqual(await host.run(removedButton), { status: "refused", code: "stale-context" });
    consent = oldConsent;
    assert.deepEqual(await host.run(host.button()), { status: "refused", code: "no-consent" });
    assert.equal(host.confirm(confirmed), false);
    assert.equal(reads, beforeSettings);
    consent = undefined;
    assert.equal(host.confirm(host.preview()), true);
    assert.deepEqual(await host.run(host.button()), { status: "fits" });
    assert.notEqual(owner.settings, savedSettings, "new installation has separate owner settings");
    assert.equal(savedSettings.preference, "TEST-saved-setting");
    assert.equal(owner.hidden, false);
    assert.equal(owner.displays, 2);
    return { actualInvocations: reads, conditionRefusals, administrativeLift: "no-regrant", reinstall: "new-id-old-consent-refused",
      settings: "retained-owner-data-new-installation-independent", installationIdentity: "synthetic-owner-input-real-compute-port", visibility: "hidden-native-result-suppressed-by-owner-receiver", requiredProviderGraph: "CHAIN-proof-required-separately" };
  } finally { host.close(); }
}
