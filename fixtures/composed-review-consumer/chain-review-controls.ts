import assert from "node:assert/strict";
import { createTitleChainPorts, selectWasmTitleChain, type TitleChainInput, type TitleChainSelection } from "./chain-wasm-consumer.js";
import { createProjectAuthority, sameProjectCandidate } from "./project-authority.js";
import { captureProjectBasis } from "./project-selection.js";

/** Passive regressions inside the same installed Title cohort; verification uses its real signed inputs. */
export async function assertTitleChainReviewControls(input: TitleChainInput, selected: TitleChainSelection) {
  const owner = createProjectAuthority(selected);
  const current = owner.authority.read();
  const candidate = selected.candidate.description;
  let invocationAdmissions = 0;
  let nativeCalls = 0;
  const ports = (resolve: Parameters<typeof createTitleChainPorts>[0], isCurrent = owner.isCurrent) =>
    createTitleChainPorts(resolve, { isCurrent, mayInvoke: () => { invocationAdmissions++; return false; },
      executionRevision: () => "TEST/review-controls", mayContinue: () => false },
    async () => { nativeCalls++; throw new Error("review-controls-must-remain-passive"); });
  const known = ports(description => sameProjectCandidate(description, candidate) ? selected : undefined);
  assert.deepEqual(known.compatibility.check({ candidate, current }), { status: "compatible" });
  const unknown = { ...candidate, generationId: candidate.generationId + "/unknown" };
  assert.deepEqual(known.compatibility.check({ candidate: unknown, current }), { status: "refused", reason: "unselected-title-candidate" });
  assert.deepEqual(ports(() => selected).compatibility.check({ candidate: { ...candidate, closureId: "TEST/other-closure" }, current }),
    { status: "refused", reason: "unselected-title-candidate" });
  assert.deepEqual(ports(() => { throw new Error("TEST/resolver-rejected"); }).compatibility.check({ candidate, current }),
    { status: "refused", reason: "unselected-title-candidate" });
  assert.deepEqual(ports(() => selected, () => false).compatibility.check({ candidate, current }),
    { status: "refused", reason: "stale-title-basis" });
  assert.deepEqual(known.compatibility.check({ candidate, current: { ...current, domainId: "TEST/other-domain" } }),
    { status: "refused", reason: "stale-title-basis" });
  assert.equal(invocationAdmissions, 0);
  assert.equal(nativeCalls, 0);

  const expected = captureProjectBasis(input.basis.installation, { ...input.basis.configuration, review: { limit: 80 } });
  const mutable = { installation: { ...expected.installation }, configuration: { ...expected.configuration, review: { limit: 80 } },
    basisId: expected.basisId };
  let checks = 0;
  const snapshot = await selectWasmTitleChain({ ...input, basis: mutable, generationId: "TEST/title-review-snapshot",
    currentBasis: () => {
      checks++;
      mutable.installation.domainId = "TEST/changed-after-capture";
      mutable.configuration.configurationRevision = "TEST/changed-after-capture";
      mutable.configuration.review.limit = 81;
      return expected.basisId;
    } });
  assert.ok(checks > 1, "Snapshot must survive mutations across actual verification awaits");
  assert.deepEqual(snapshot.installation, expected.installation);
  assert.deepEqual(snapshot.configuration, expected.configuration);
  assert.equal(snapshot.basisId, expected.basisId);
  assert.notEqual(snapshot.installation, mutable.installation);
  assert.notEqual(snapshot.configuration, mutable.configuration);
  assert.notEqual(snapshot.configuration.review, mutable.configuration.review);
  assert.equal(Object.isFrozen(snapshot.installation), true);
  assert.equal(Object.isFrozen(snapshot.configuration), true);
  assert.equal(Object.isFrozen(snapshot.configuration.review), true);
  await assert.rejects(selectWasmTitleChain({ ...input, basis: mutable }), { message: "title-basis-identity-mismatch" });
  assert.equal(invocationAdmissions, 0);
  assert.equal(nativeCalls, 0);
  return Object.freeze({ compatibilityCases: 6, verifiedSnapshotMutation: true, staleBasisIdentity: "refused",
    nestedBasisFrozen: true, invocationAdmissions, nativeCalls });
}
