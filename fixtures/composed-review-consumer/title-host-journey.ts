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
  const refusalsBeforeRead: { readonly scenario: string; readonly code: Extract<TitleOutcome, { status: "refused" }>["code"] }[] = [];
  const refuseBeforeRead = async (scenario: string, button: Parameters<typeof host.run>[0], code: Extract<TitleOutcome, { status: "refused" }>["code"], target = host) => {
    const before = reads;
    const result = await target.run(button);
    assert.deepEqual(result, { status: "refused", code });
    assert.equal(reads, before);
    assert.ok(result.status === "refused");
    refusalsBeforeRead.push(Object.freeze({ scenario, code: result.code }));
  };
  try {
    await refuseBeforeRead("missing-consent", { ...host.button(), ...context }, "no-consent");
    assert.equal(reads, 0);
    const preview = host.preview();
    assert.equal(JSON.stringify(preview).includes("Empty title"), false);
    assert.equal(host.confirm({ ...preview, artifacts: [...preview.artifacts, "TEST-substituted-artifact"] }), false);
    assert.equal(host.confirm({ ...preview, policyRevision: "TEST-stale-policy" }), false);
    context = { ...context, user: "TEST-other-user" };
    assert.equal(host.confirm(preview), false);
    await refuseBeforeRead("different-user", { ...host.button(), ...context }, "no-consent");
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
    await refuseBeforeRead("changed-document", oldButton, "stale-context");
    assert.equal(reads, before);
    allowed = false;
    await refuseBeforeRead("revoked-document-access", { ...host.button(), ...context }, "no-document-access");
    assert.equal(reads, before);
    allowed = true;
    context = { ...context, workspace: "TEST-other-workspace" };
    await refuseBeforeRead("different-workspace", { ...host.button(), ...context }, "no-consent");
    assert.equal(reads, before);
    context = { ...context, workspace: selected.workspace };
    consent = undefined;
    await refuseBeforeRead("revoked-consent", { ...host.button(), ...context }, "no-consent");
    // Reopening a panel cannot recreate the owner's revoked consent.
    const reopened = createTitleHost(ports);
    try { await refuseBeforeRead("reopen-after-revoke", { ...reopened.button(), ...context }, "no-consent", reopened); }
    finally { reopened.close(); }
    assert.equal(panel.length, 3);
    const ownerTransitions = await observePersonalOwnerFacts(input);
    return Object.freeze({ status: "passed", actualInvocations: 3 + ownerTransitions.actualInvocations, privateDisplays: panel.length,
      ownerTransitions,
      refusalsBeforeRead: Object.freeze(refusalsBeforeRead) });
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
  type Conditions = { readonly audience: readonly string[]; readonly field: string; readonly recipient: string; readonly trigger: string;
    readonly limit: number; readonly profile: string; readonly destination: string };
  const baseline: Conditions = Object.freeze({ audience: Object.freeze([initial.user]), field: "title", recipient: initial.user,
    trigger: "button", limit: 256, profile: initial.candidate.profile, destination: "personal-panel" });
  const owner: { hidden: boolean; conditions: Conditions; settings: { readonly configurationRevision: string; readonly preference: string }; displays: number } = { hidden: false, conditions: baseline, settings: Object.freeze({ configurationRevision: initial.configurationRevision, preference: "TEST-saved-setting" }), displays: 0 };
  const savedSettings = owner.settings;
  const context: TitleContext = { user: initial.user, workspace: initial.workspace, document: "TEST-owner-document", revision: "1" };
  const selection = (): TitleSelection => ({ ...desired, candidate: { ...desired.candidate, profile: owner.conditions.profile },
    configurationRevision: owner.settings.configurationRevision,
    policyRevision: JSON.stringify([initial.policyRevision, owner.conditions.audience, owner.conditions.field, owner.conditions.recipient,
      owner.conditions.trigger, owner.conditions.limit, owner.conditions.profile, owner.conditions.destination]) });
  const supported = () => owner.conditions.audience.length === 1 && owner.conditions.audience[0] === initial.user &&
    owner.conditions.field === "title" && owner.conditions.recipient === initial.user && owner.conditions.trigger === "button" &&
    owner.conditions.limit === 256 && owner.conditions.profile === initial.candidate.profile && owner.conditions.destination === "personal-panel";
  const ports: TitleHostPorts = { current: () => context, selection, consent: () => consent, authorityRevision: () => String(epoch),
    isActiveCandidate: candidate => installed && !suspended && input.isActiveCandidate(candidate),
    canRead: captured => supported() && owner.conditions.audience.includes(captured.user) && captured.workspace === context.workspace,
    readTitle: () => { assert.equal(owner.conditions.field, "title"); assert.ok("Empty title".length <= owner.conditions.limit); reads++; return "Empty title"; }, invoke: input.invoke,
    confirm: preview => { if (!supported()) return false; consent = preview; epoch++; return true; },
    receive: (captured, candidate) => {
      if (owner.hidden || !installed || suspended || consent === undefined || !input.isActiveCandidate(candidate) || !supported() ||
        captured.user !== context.user || captured.workspace !== context.workspace || captured.document !== context.document || captured.revision !== context.revision ||
        owner.conditions.recipient !== captured.user || owner.conditions.destination !== "personal-panel" ||
        consent.policyRevision !== selection().policyRevision || consent.configurationRevision !== owner.settings.configurationRevision) return false;
      owner.displays++; return true;
    } };
  const host = createTitleHost(ports);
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
    const useful = await host.run(host.button());
    assert.deepEqual(useful, { status: "fits" });
    assert.equal(owner.displays, 1, "visible owner receiver displays an actual useful result");
    const receiverContextRefusals: string[] = [];
    for (const field of ["user", "workspace", "document", "revision"] as const) {
      const before: { readonly displays: number; readonly reads: number } = { displays: owner.displays, reads };
      assert.equal(ports.receive({ ...context, [field]: "TEST/changed-" + field }, initial.candidate, useful), false);
      assert.deepEqual({ displays: owner.displays, reads }, before);
      receiverContextRefusals.push(field);
    }
    assert.equal(owner.settings, savedSettings, "administrative changes preserve owner settings");
    const conditionRefusals: { readonly condition: string; readonly code: string; readonly requested: unknown }[] = [];
    desired = { ...initial, artifacts: [...initial.artifacts, "sha256:" + "0".repeat(64)] };
    const beforeArtifacts = reads;
    assert.equal(host.confirm(confirmed), false);
    assert.deepEqual(await host.run(host.button()), { status: "refused", code: "no-consent" });
    assert.equal(reads, beforeArtifacts);
    conditionRefusals.push({ condition: "artifact-set", code: "no-consent", requested: desired.artifacts });
    desired = initial;
    const changed: readonly { readonly condition: keyof Conditions; readonly value: Conditions }[] = [
      { condition: "audience", value: { ...baseline, audience: Object.freeze([...baseline.audience, "TEST/additional-user"]) } },
      { condition: "field", value: { ...baseline, field: "document" } },
      { condition: "recipient", value: { ...baseline, recipient: "TEST/other-recipient" } },
      { condition: "trigger", value: { ...baseline, trigger: "automatic" } },
      { condition: "limit", value: { ...baseline, limit: 257 } },
      { condition: "profile", value: { ...baseline, profile: "TEST/unsupported-profile" } },
      { condition: "destination", value: { ...baseline, destination: "external" } },
    ];
    for (const change of changed) {
      owner.conditions = Object.freeze(change.value);
      const beforeChange = reads;
      assert.notEqual(selection().policyRevision, confirmed.policyRevision, change.condition + " must bind actual owner conditions");
      assert.equal(host.confirm(confirmed), false);
      assert.equal(host.confirm(host.preview()), false, "unsupported owner conditions cannot be consented into this profile");
      const code = change.condition === "profile" ? "inactive-generation" : "no-consent";
      assert.deepEqual(await host.run(host.button()), { status: "refused", code });
      assert.equal(reads, beforeChange);
      conditionRefusals.push({ condition: change.condition, code, requested: owner.conditions[change.condition] });
    }
    owner.conditions = baseline;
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
    return { actualInvocations: reads, conditionRefusals, receiverContextRefusals, conditionsModel: "closed-synthetic-owner-profile-using-actual-ports", administrativeLift: "no-regrant", reinstall: "new-id-old-consent-refused",
      settings: "retained-owner-data-new-installation-independent", installationIdentity: "synthetic-owner-input-real-compute-port", visibility: "hidden-native-result-suppressed-by-owner-receiver", requiredProviderGraph: "CHAIN-proof-required-separately" };
  } finally { host.close(); }
}
