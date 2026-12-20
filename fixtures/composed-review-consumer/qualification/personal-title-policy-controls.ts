import assert from "node:assert/strict";
import { createPersonalTitlePolicy, type PersonalTitleBasis } from "./personal-title-policy.js";

/** Native PG policy controls; alone these make no guest-execution or LMU-history claim. */
export async function observePersonalTitlePolicyControls(socket: string, bin: string) {
  let basis: PersonalTitleBasis = { user: "TEST/user", workspace: "TEST/workspace", installation: "TEST/policy-controls", domainId: "TEST/policy-controls",
    artifacts: ["sha256:" + "a".repeat(64)], policyRevision: "1", configurationRevision: "1", authorityRevision: "1",
    permission: "personal-title/button/self", candidate: { generationId: "TEST/policy-control-B" } };
  const policy = createPersonalTitlePolicy({ socket, bin, current: () => basis });
  await policy.install();
  assert.equal(await policy.confirm("controls/no-trial", basis), false);
  assert.equal(await policy.trial("controls/failed-trial", basis, async () => ({ successful: false, cleanupComplete: true })), false);
  assert.equal(await policy.trial("controls/unknown-cleanup", basis, async () => ({ successful: true, cleanupComplete: false })), false);
  assert.equal(await policy.inspect("controls/failed-trial"), undefined);
  assert.equal(await policy.inspect("controls/unknown-cleanup"), undefined);
  let starts = 0;
  let lookups = 0;
  let reconciliations = 0;
  const ports = {
    start: () => { starts++; return "policy-effect"; },
    original: async (_id: string) => { lookups++; return { status: "unknown" as const }; },
    reconcile: async () => { reconciliations++; },
  };
  const captured = structuredClone(basis);
  assert.equal(await policy.trial("controls/race", basis, async () => ({ successful: true, cleanupComplete: true })), true);
  assert.equal(await policy.confirm("controls/race", basis), true);
  const tabs = await Promise.all(["controls/tab-a", "controls/tab-b"].map(attempt => policy.begin("controls/race", attempt, basis, {
    ...ports, start: async () => {
      assert.equal((await policy.inspect("controls/race"))?.attempt, attempt, "Durable record precedes effect");
      starts++; return attempt;
    },
  })));
  const started = tabs.find(result => result.status === "started");
  assert.ok(started?.status === "started");
  const winningAttempt = await started.result;
  assert.equal(tabs.filter(result => result.status === "started").length, 1);
  assert.deepEqual(tabs.find(result => result.status === "refused"), { status: "refused", reason: "consent-already-used" });
  assert.equal(starts, 1);
  for (let i = 0; i < 2; i++) assert.deepEqual(await policy.begin("controls/race", winningAttempt, captured, ports),
    { status: "observed", original: { status: "unknown" } });
  assert.equal(starts, 1, "Unknown original never permits a new effect");
  assert.equal(lookups, 2); assert.equal(reconciliations, 2);
  assert.deepEqual(await policy.begin("controls/race", winningAttempt, { ...captured, installation: "TEST/another" }, ports),
    { status: "refused", reason: "stale-basis" });
  basis = { ...basis, authorityRevision: "2" };
  assert.deepEqual(await policy.begin("controls/race", winningAttempt, captured, ports), { status: "refused", reason: "stale-basis" });
  basis = captured;
  await policy.revoke("controls/race");
  assert.deepEqual(await policy.begin("controls/race", winningAttempt, basis, ports), { status: "refused", reason: "consent-unavailable" });
  const unavailable = createPersonalTitlePolicy({ socket: socket + "/absent", bin, current: () => basis });
  await assert.rejects(unavailable.begin("controls/storage-failure", "controls/never-start", basis, ports), /personal.storage-unavailable/u);
  assert.equal(starts, 1);
  return { profile: "personal-title-owner-policy-TEST", storage: "same-private-postgres", competingTabs: 2, effects: starts,
    unknownObservations: lookups, reconciliations, storageFailureNoEffect: true, trialAndCleanupRequired: true,
    revokedAndChangedBasisRefused: true, limitation: "Policy only; actual LMU cold-process recovery is the separate project-postgres campaign." };
}

if (import.meta.main) console.log(JSON.stringify(await observePersonalTitlePolicyControls(process.argv[2]!, process.argv[3]!)));
