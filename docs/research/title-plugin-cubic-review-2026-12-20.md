---
id: research.title-plugin-cubic-review-2026-12-20
type: research
status: active
owner: architecture
summary: Disposition of 62 review findings with source checkpoints, scoped guarantees, manual verification and remaining delivery gates.
---

# Title plugin Cubic review, 2026-12-20

<!-- cspell:words PRRT EEXIST pubgrub multibyte uninspectable -->

## Dispositions

The post-review Source 25 manual joined campaign passed on `143dfc64f818b80111375ad8f8c3380c10281f29`; CI, admission, merge and publication remain separate gates. Numbers follow the original 62-finding order on [PR #113](https://github.com/agent-teams-ai/extension-foundation/pull/113). The final column summarizes the reviewed failure, not the fixed behavior. Fixed records a committed owner disposition; the seven historical evidence findings are now frozen at `0f03970`. Scoped findings retain the narrower guarantees below.

| Finding / thread | Reviewed source | Reviewed issue / disposition |
| --- | --- | --- |
| 1 / `PRRT_kwDOT3iDsc7GtG_B` | [architecture/checks/source-safety.mjs](../../architecture/checks/source-safety.mjs) | Fixed — `facffe7`. The `unknown` alias exception stops tracking values placed in object properties, so descriptor-derived functions can escape and be invoked without triggering source safety. |
| 2 / `PRRT_kwDOT3iDsc7GtG_I` | [packages/artifact-planner/src/features/artifact-planning/model.ts](../../packages/artifact-planner/src/features/artifact-planning/model.ts) | Fixed — `8170646`. The new Host point field can crash planning on malformed input because `plan` dereferences `dataContract` before validating it. |
| 3 / `PRRT_kwDOT3iDsc7GtG_L` | [fixtures/composed-review-consumer/chain-wasm-consumer.ts](../../fixtures/composed-review-consumer/chain-wasm-consumer.ts) | Fixed — `99e380c`. An unknown or stale candidate makes `CompatibilityPort.check` throw instead of returning a refusal, turning normal LMU candidate rejection into an exceptional update path. |
| 4 / `PRRT_kwDOT3iDsc7GtG_b` | [fixtures/composed-review-consumer/qualification/title-installation-removal.ts](../../fixtures/composed-review-consumer/qualification/title-installation-removal.ts) | Fixed — `a486d7a`. A partial installation leaves files without a record or removal obligation, making the directory uninspectable and unrecoverable while retries hit `EEXIST`. |
| 5 / `PRRT_kwDOT3iDsc7GtG_e` | [tests/fixtures/packaged-artifact/title-authoring-session.ts](../../tests/fixtures/packaged-artifact/title-authoring-session.ts) | Fixed — `30c9114`. This DTO advertises `"unknown"` as a valid result, but the installed boundary validator rejects that status and discards the producer’s allowlisted unknown-publication facts. |
| 6 / `PRRT_kwDOT3iDsc7GtG_g` | [tests/title-runtime-memory-evidence.test.ts](../../tests/title-runtime-memory-evidence.test.ts) | Fixed — `d2f273b`. This regression test is not included in any checked test command, so changes to `requireContainerOom` can break without this test running. |
| 7 / `PRRT_kwDOT3iDsc7GtG_i` | [docs/research/evidence/title-test-campaign-snapshot19-20261220.index.json](../../docs/research/evidence/title-test-campaign-snapshot19-20261220.index.json) | Fixed — `0f03970`. This index references a source log that is not included in the repository or snapshot archive, so its SHA-256 and selected lines cannot be verified; lines 49–56 are absent even from the bundled 42-line summary. |
| 8 / `PRRT_kwDOT3iDsc7GtG_k` | [tests/fixtures/packaged-artifact/project-kit-profile.ts](../../tests/fixtures/packaged-artifact/project-kit-profile.ts) | Fixed — `1af0234`. This widening allows `ProjectKitEvidence` to compile with a project profile paired with the title LMU version, or vice versa. |
| 9 / `PRRT_kwDOT3iDsc7GtG_n` | [tests/qualification/artifact/title-panel-qualification.ts](../../tests/qualification/artifact/title-panel-qualification.ts) | Fixed — `280f91a / 3cd7e0d`. Concurrent snapshots can overwrite a newer authority with an older read, causing later clicks to use a retired generation after an update. |
| 10 / `PRRT_kwDOT3iDsc7GtG_q` | [fixtures/composed-review-consumer/chain-wasm-consumer.ts](../../fixtures/composed-review-consumer/chain-wasm-consumer.ts) | Fixed — `99e380c`. The returned selection retains caller-owned `basis.installation` and `basis.configuration` references. |
| 11 / `PRRT_kwDOT3iDsc7GtG_t` | [tests/qualification/artifact/authoring-actions.ts](../../tests/qualification/artifact/authoring-actions.ts) | Fixed — `30c9114`. This accepts metadata with omitted optional contributions, so `check` reports success while the subsequent TEST preparation rejects the same declaration as invalid metadata. |
| 12 / `PRRT_kwDOT3iDsc7GtG_z` | [docs/research/evidence/adr23-local-correction-20261220.json](../../docs/research/evidence/adr23-local-correction-20261220.json) | Fixed — `0f03970`. `candidate.path` names the corrected ADR while `candidate.sha256` and `candidate.immutableDigest` describe the withdrawn, uncommitted version. |
| 13 / `PRRT_kwDOT3iDsc7GtG_-` | [fixtures/composed-review-consumer/title-host-lifecycle.ts](../../fixtures/composed-review-consumer/title-host-lifecycle.ts) | Fixed — `9492adb`. The serving-unavailable behavior is fabricated by this qualification helper instead of coming from the actual Host or serving port state, so the campaign does not verify that a committed B failure disables subsequent B commands before reads. |
| 14 / `PRRT_kwDOT3iDsc7GtHAF` | [architecture/title-test-consumer-profile.json](../../architecture/title-test-consumer-profile.json) | Fixed — `2d48c4d`. The declared CMS enforcement command depends on `tsconfig.title-cms.json`, but this profile does not bind that file. |
| 15 / `PRRT_kwDOT3iDsc7GtHAH` | [docs/research/evidence/title-cms-snapshot2-20261220.json](../../docs/research/evidence/title-cms-snapshot2-20261220.json) | Fixed — `0f03970`. This manifest references an untracked source archive that is not retained in the repository, so the recorded source digests cannot be independently verified or used to reproduce the claimed CMS snapshot. |
| 16 / `PRRT_kwDOT3iDsc7GtHAJ` | [packages/artifact-planner/src/features/artifact-planning/planner.ts](../../packages/artifact-planner/src/features/artifact-planning/planner.ts) | Fixed — `8170646`. The binding diff treats installation and removal as rebinding. |
| 17 / `PRRT_kwDOT3iDsc7GtHAN` | [docs/research/evidence/title-test-controls-snapshot15-20261220.manifest.json](../../docs/research/evidence/title-test-controls-snapshot15-20261220.manifest.json) | Fixed — `0f03970`. This source manifest cannot be independently verified from the committed evidence: its hashes describe 13 historical file versions that are no longer present, while the three exact patch/archive inputs are not retained. |
| 18 / `PRRT_kwDOT3iDsc7GtHAP` | [fixtures/composed-review-consumer/chain-consumer.ts](../../fixtures/composed-review-consumer/chain-consumer.ts) | Fixed — `99e380c`. These decoders silently replace malformed UTF-8, so a signed artifact can be admitted with release or contribution metadata different from its captured bytes. |
| 19 / `PRRT_kwDOT3iDsc7GtHAR` | [fixtures/composed-review-consumer/title-authoring-session.ts](../../fixtures/composed-review-consumer/title-authoring-session.ts) | Fixed — `30c9114`. Fatal UTF-8 decode failures are returned as `unknown-outcome`, even though no publication or update effect was attempted. |
| 20 / `PRRT_kwDOT3iDsc7GtHAS` | [fixtures/composed-review-consumer/qualification/title-provider-removal.ts](../../fixtures/composed-review-consumer/qualification/title-provider-removal.ts) | Fixed — `a486d7a`. Disabling the required owner does not close its live runtime, so the removed provider's old generation remains owned until the whole scenario finishes. |
| 21 / `PRRT_kwDOT3iDsc7GtHAU` | [tests/qualification/artifact/authoring-kit.ts](../../tests/qualification/artifact/authoring-kit.ts) | Fixed — `30c9114`. The executable coordinator is only bound to the mutable `supplement.json`, so the delivered package has no immutable anchor for the qualified runtime. |
| 22 / `PRRT_kwDOT3iDsc7GtHAY` | [packages/README.md](../../packages/README.md) | Fixed — `04f729e`. The documented signed-candidate command is missing the required metadata argument, so it always fails with a usage error. |
| 23 / `PRRT_kwDOT3iDsc7GtHAa` | [tests/qualification/spikes.test.ts](../../tests/qualification/spikes.test.ts) | Fixed — `2d48c4d`. This change weakens the qualification assertions by discarding the matcher’s per-contribution diagnostics. |
| 24 / `PRRT_kwDOT3iDsc7GtHAe` | [tests/qualification/artifact/title-cleanup-restart-qualification.ts](../../tests/qualification/artifact/title-cleanup-restart-qualification.ts) | Fixed — `a486d7a`. The audit-size check measures compact JSON, but the artifact writer emits pretty-printed JSON, so the promised 64 KiB bound is not enforced for the file consumers receive. |
| 25 / `PRRT_kwDOT3iDsc7GtHAi` | [tests/qualification/contribution-compatibility.test.ts](../../tests/qualification/contribution-compatibility.test.ts) | Fixed — `2d48c4d`. This helper weakens every migrated entry-refusal assertion to a reason and key-set check, so a matcher returning the wrong contribution metadata would still pass. |
| 26 / `PRRT_kwDOT3iDsc7GtHAl` | [fixtures/extism-title-profile/src/preflight.rs](../../fixtures/extism-title-profile/src/preflight.rs) | Fixed — `d2f273b`. This file duplicates the mature native preflight implementation almost verbatim, so future parser or policy fixes can diverge between the two profiles. |
| 27 / `PRRT_kwDOT3iDsc7GtHAo` | [packages/artifact-planner/test/features/artifact-planning/point-owners.test.ts](../../packages/artifact-planner/test/features/artifact-planning/point-owners.test.ts) | Fixed — `8170646`. The legacy-input check is not executed; it only reports the projected byte size. |
| 28 / `PRRT_kwDOT3iDsc7GtHAr` | [docs/README.md](../../docs/README.md) | Fixed — `04f729e`. These links are indexed under the wrong section, so the documentation presents the migration and TEST evidence as advisory Paradev references rather than current architecture and qualification material. |
| 29 / `PRRT_kwDOT3iDsc7GtHAu` | [architecture/checks/plugin-qualification/input-map.ts](../../architecture/checks/plugin-qualification/input-map.ts) | Fixed — `599a427`. `title-runtime-memory-evidence.ts` is a direct input to the maintained native campaign, but it is missing from `titleNativeFiles`; changes to it therefore run the registry and desktop profiles unnecessarily. |
| 30 / `PRRT_kwDOT3iDsc7GtHAw` | [tests/qualification/artifact/author-host.ts](../../tests/qualification/artifact/author-host.ts) | Fixed — `53d3f55`. Pass the live `registry` to both new title publication paths instead of the signed `base` fixture. |
| 31 / `PRRT_kwDOT3iDsc7GtHAz` | [fixtures/composed-review-consumer/title-authoring-session.ts](../../fixtures/composed-review-consumer/title-authoring-session.ts) | Fixed — `30c9114`. A stale snapshot during publication permanently poisons this session because `candidate` retains its rejected promise. |
| 32 / `PRRT_kwDOT3iDsc7GtHA0` | [docs/research/evidence/title-test-campaign-snapshot13-20261220.manifest.json](../../docs/research/evidence/title-test-campaign-snapshot13-20261220.manifest.json) | Fixed — `0f03970`. This manifest records hashes for source artifacts that are not retained in the repository, while its base commit is not part of the PR history. |
| 33 / `PRRT_kwDOT3iDsc7GtHA1` | [fixtures/composed-review-consumer/title-panel.ts](../../fixtures/composed-review-consumer/title-panel.ts) | Fixed — `280f91a`. The panel rejects valid `TitleOutcome` remarks longer than 1,280 characters. |
| 34 / `PRRT_kwDOT3iDsc7GtHA2` | [fixtures/composed-review-consumer/qualification/title-installation-removal.ts](../../fixtures/composed-review-consumer/qualification/title-installation-removal.ts) | Scoped — `a486d7a`: trusted private root and serialized writers; no arbitrary same-UID atomic unlink guarantee. The identity-bound check is not atomic with `unlink`, so a concurrent writer can replace the path after validation and recovery can delete the replacement. |
| 35 / `PRRT_kwDOT3iDsc7GtHA3` | [packages/artifact-planner/test/features/artifact-planning/public-profile.test.ts](../../packages/artifact-planner/test/features/artifact-planning/public-profile.test.ts) | Fixed — `8170646`. This fixture replacement removes coverage for rejecting the legacy `extensions` manifest shape. |
| 36 / `PRRT_kwDOT3iDsc7GtHA5` | [tests/qualification/contribution-compatibility.ts](../../tests/qualification/contribution-compatibility.ts) | Fixed — `04f729e`. This re-export makes the qualification fixture exercise the installed core matcher, while the maintained qualification documentation still claims that this file independently implements the old five-field matcher. |
| 37 / `PRRT_kwDOT3iDsc7GtHA-` | [tests/fixtures/packaged-artifact/catalog-joined-consumer.ts](../../tests/fixtures/packaged-artifact/catalog-joined-consumer.ts) | Fixed — `99e380c`. This duplicates the planner’s publisher-namespace validation and bypasses its canonical refusal path. |
| 38 / `PRRT_kwDOT3iDsc7GtHBB` | [tests/qualification/contribution-compatibility.test.ts](../../tests/qualification/contribution-compatibility.test.ts) | Fixed — `2d48c4d`. This mutation test does not cover the new `extensionPoint` descriptor. |
| 39 / `PRRT_kwDOT3iDsc7GtHBH` | [packages/artifact-planner/README.md](../../packages/artifact-planner/README.md) | Fixed — `8170646`. Artifact replacement does not always avoid rebind: an optional plugin provider can be replaced by a release with different point support, changing the binding status. |
| 40 / `PRRT_kwDOT3iDsc7GtHBJ` | [packages/artifact-planner/README.md](../../packages/artifact-planner/README.md) | Fixed — `8170646`. This sentence overstates `incompatible-point-binding`: mandatory mismatches and forbidden Host operations resolve as `unsatisfiable`, while that reason applies to selected plugin bindings. |
| 41 / `PRRT_kwDOT3iDsc7GtHBO` | [docs/architecture/plugin-delivery-plan.md](../../docs/architecture/plugin-delivery-plan.md) | Fixed — `04f729e`. This ledger marks cold restart and joined publication/recovery as outstanding, but the linked Source 19 verification record reports those controls passed. |
| 42 / `PRRT_kwDOT3iDsc7GtHBP` | [fixtures/composed-review-consumer/project-host.ts](../../fixtures/composed-review-consumer/project-host.ts) | Fixed — `1af0234`. `readProjectCleanupReport` duplicates cleanup debts when a generation appears in both the runtime generation list and an attempt lifetime. |
| 43 / `PRRT_kwDOT3iDsc7GtHBQ` | [fixtures/composed-review-consumer/qualification/title-authoring-driver.ts](../../fixtures/composed-review-consumer/qualification/title-authoring-driver.ts) | Fixed — `280f91a / 3cd7e0d`. This request reader corrupts valid UTF-8 when a multibyte character spans two HTTP chunks. |
| 44 / `PRRT_kwDOT3iDsc7GtHBT` | [docs/research/evidence/title-template-candidate13-20261220.receipt.json](../../docs/research/evidence/title-template-candidate13-20261220.receipt.json) | Fixed — `0f03970`. This receipt does not bind the recorded command exits to the candidate that was tested: the input snapshots and source changes have no retained bytes or content digests. |
| 45 / `PRRT_kwDOT3iDsc7GtHBU` | [fixtures/composed-review-consumer/qualification/title-history.ts](../../fixtures/composed-review-consumer/qualification/title-history.ts) | Fixed — `1af0234`. A lock-descriptor/setup failure leaks the PostgreSQL store because it occurs before the `try/finally` that closes it. |
| 46 / `PRRT_kwDOT3iDsc7GtHBW` | [fixtures/composed-review-consumer/title-host-journey.ts](../../fixtures/composed-review-consumer/title-host-journey.ts) | Fixed — `9492adb`. This assertion does not prove that owner settings survive the configuration changes above because `settings` is an immutable local snapshot disconnected from `desired` and every port. |
| 47 / `PRRT_kwDOT3iDsc7GtHBX` | [fixtures/composed-review-consumer/title-host-journey.ts](../../fixtures/composed-review-consumer/title-host-journey.ts) | Fixed — `9492adb`. `hidden` never reaches a host or owner callback, so this toggle cannot exercise visibility behavior; the consent assertion is therefore tautological. |
| 48 / `PRRT_kwDOT3iDsc7GtHBZ` | [fixtures/composed-review-consumer/qualification/title-authoring-driver.ts](../../fixtures/composed-review-consumer/qualification/title-authoring-driver.ts) | Fixed — `280f91a / 3cd7e0d`. The response budget is enforced after buffering the entire body, so a malformed local publisher response can exhaust memory before the 512 KiB limit is checked. |
| 49 / `PRRT_kwDOT3iDsc7GtHBb` | [tests/qualification/artifact/title-history-qualification.ts](../../tests/qualification/artifact/title-history-qualification.ts) | Fixed — `a486d7a`. This count-pressure qualification does not verify that the recent-history budget retains the expected three originals. |
| 50 / `PRRT_kwDOT3iDsc7GtHBd` | [tests/fixtures/packaged-artifact/title-rule-contract.ts](../../tests/fixtures/packaged-artifact/title-rule-contract.ts) | Fixed — `9492adb`. These exported descriptors are not runtime-immutable: callers can mutate bindings, contract arrays, or `chainPoints` operation lists after import, changing later admission decisions or published offers. |
| 51 / `PRRT_kwDOT3iDsc7GtHBe` | [tests/fixtures/packaged-artifact/title-host-policy.ts](../../tests/fixtures/packaged-artifact/title-host-policy.ts) | Fixed — `9492adb`. The Host rejects findings containing semicolons even though the panel contract accepts them. |
| 52 / `PRRT_kwDOT3iDsc7GtHBf` | [fixtures/extism-title-profile/src/preflight.rs](../../fixtures/extism-title-profile/src/preflight.rs) | Fixed — `d2f273b`. The preflight bounds the number of function types but not their signature arity, and its 64-local check excludes parameters. |
| 53 / `PRRT_kwDOT3iDsc7GtHBg` | [docs/research/evidence/adr23-premature-local-candidate-20261220.md.txt](../../docs/research/evidence/adr23-premature-local-candidate-20261220.md.txt) | Fixed — `04f729e`. This relative link is broken in the evidence copy, so readers cannot reach the verification record. |
| 54 / `PRRT_kwDOT3iDsc7GtHBh` | [fixtures/pubgrub-wasm-spike/ts/corpus.ts](../../fixtures/pubgrub-wasm-spike/ts/corpus.ts) | Fixed — `8170646`. The v3 point arrays are omitted from the input permutation, so the determinism oracle can miss order-dependent planner regressions in the newly added contract. |
| 55 / `PRRT_kwDOT3iDsc7GtHBi` | [packages/node-artifact/src/features/verified-artifact/contracts.ts](../../packages/node-artifact/src/features/verified-artifact/contracts.ts) | Fixed — `04f729e`. The new public Wasm asset profile contradicts the package README, which still says additional assets refuse and omits `captureProfile`/Wasm `readAsset()`. |
| 56 / `PRRT_kwDOT3iDsc7GtHBn` | [packages/node-artifact/test/features/verified-artifact/manifest.test.ts](../../packages/node-artifact/test/features/verified-artifact/manifest.test.ts) | Fixed — `9e666eb`. This case couples executable media with a `.wasm` suffix, so it would not catch a regression that admits `application/wasm` under an innocuous path such as `another.bin`. |
| 57 / `PRRT_kwDOT3iDsc7GtHBr` | [packages/node-artifact/src/features/verified-artifact/verify.ts](../../packages/node-artifact/src/features/verified-artifact/verify.ts) | Fixed — `9e666eb`. The opt-in verifier path has no end-to-end coverage: current checks bypass `createWasmArtifactVerifier` and read assets from a hand-built map. |
| 58 / `PRRT_kwDOT3iDsc7GtHBv` | [docs/architecture/extension-operations-and-dependency-resolution.md](../../docs/architecture/extension-operations-and-dependency-resolution.md) | Fixed — `04f729e`. This assigns current planner-v3 policy ownership only to ADR-0021, but accepted ADR-0022 replaces and refines that policy. |
| 59 / `PRRT_kwDOT3iDsc7GtHB2` | [fixtures/composed-review-consumer/qualification/title-provider-removal.ts](../../fixtures/composed-review-consumer/qualification/title-provider-removal.ts) | Fixed — `a486d7a`. The neighbor preservation assertion is vacuous because the neighbor runs outside both LMU hosts. |
| 60 / `PRRT_kwDOT3iDsc7Gtp7P` | [.github/workflows/package-conformance.yml](../../.github/workflows/package-conformance.yml) | Fixed — `d2f273b`. This receipt opt-in makes `packed.qualification.ts` retain failed title-chain inputs and cleanup journals, but the workflow never uploads that directory. |
| 61 / `PRRT_kwDOT3iDsc7Gtp7U` | [tests/qualification/title-runtime.ts](../../tests/qualification/title-runtime.ts) | Scoped — `d2f273b`: fixed compiler/OS controls; canonical adapter separately tested in the same campaign. `specimen` adds a second Docker lifecycle implementation instead of using the canonical adapter path. |
| 62 / `PRRT_kwDOT3iDsc7Gtp7W` | [docs/research/evidence/title-runtime-v2-ci-failure-20261220.summary.json](../../docs/research/evidence/title-runtime-v2-ci-failure-20261220.summary.json) | Fixed — `0f03970`. `watchSha256` is not independently verifiable because the hashed watcher output is neither retained nor referenced. |

## Focused evidence and scoped guarantees

Focused observations below retain their original source checkpoints. The
[Source 25 verification record](title-rule-test-verification-2026-12-20.md#post-review-source-25-installed-test-campaign)
and [canonical retained index](evidence/title-test-post-review-snapshot25-20261220.index.json)
record the actual manual campaign on `143dfc64f818b80111375ad8f8c3380c10281f29`:
449,727.924734 ms for the main test, 449,732.745524 ms overall, following strict
preflight with 299 qualification tests and two CMS cases. Independent Host
review mapped all 38 criteria to their named stages. This is scoped manual
source evidence, not an assertion that every stage was rerun in that one test.

Historical failures remain separate: manual Source 21 stopped at CMS before
E2E, while its [CI producer 50656318141](https://github.com/agent-teams-ai/extension-foundation/actions/runs/50656318141)
attempted artifact E2E and failed copied author/Host relative imports. Source
22 failed source dependencies after passing CMS. Source 23 passed preflight;
no Source 23 E2E is claimed. Source 24's manual campaign failed its custody
control; its separate [CI run 50657679293](https://github.com/agent-teams-ai/extension-foundation/actions/runs/50657679293)
succeeded on historical `7ecf5779…` source. Neither result substitutes for
Source 25 evidence or admission. The verification record retains the fixes
and exact failure contexts without relabeling them as passes.

- Classifier `facffe7`: independent review GO; 48 classifier cases and one parser control passed.
- Core/planner `8170646`: 19 focused tests, strict TypeScript 7.0.2 and 89 real Wasm cases. Owner receipt SHA-256 `eb05676575bc03adf47ce42af573fcb88df6ca792a5b009a337d2c4dd85198d4`.
- Chain `99e380c`: actual installed signed controls, nested basis snapshots and stale-ID refusal with zero admission/VM calls. Owner report SHA-256 `83f0b4543110dbf35612f2949da1d9c0c58df23572b3afc5b6d7f4a51cc1df65`.
- CMS `2d48c4d`: 107 focused cases passed. `4e7c316` wires the additional owned sources and test roster; Source 25 subsequently passed both CMS cases.
- Removal `a486d7a`: owner strict compilation, CMS and actual removal/fault controls passed. Finding 34 assumes a trusted private same-UID root, external locking and in-process writer exclusion. It does not promise an atomic Node unlink primitive or protection from adversarial same-UID path replacement after identity inspection.
- Native `d2f273b`: maintained adapter/RUN receipt SHA-256 `065ab89f08c78f53f1e880d3d9f991bd0e9b2615d273b397df37ada1d4c8c43b`; image `sha256:6806c1143d5e048513e96f7d031142d341a5c669ebc9f5606ba17040929f9154`. Finding 61 retains fixed raw-container compiler/OS controls because the canonical adapter accepts neither arbitrary commands nor custom limits. They share finite command, cleanup-obligation and reconciliation contracts. The same campaign separately exercises actual adapter compilation/invocation, physical cancellation, cleanup-unknown recovery and a healthy next call. Raw controls do not substitute for adapter evidence.
- Native selection `599a427`: the red control selected three profiles before the fix; two focused selection/shared-boundary tests passed afterwards.
- Author `30c9114`: four focused portable controls passed; Source 25 subsequently passed the actual session controls. Trusted CLI/archive provenance anchors the runtime pin; this is not a general OS sandbox claim.
- API `9e666eb`: independent Core review GO and actual signed installed Wasm-assets capture evidence at its original checkpoint; final-archive CI qualification remains separate.
- Historical retention `0f03970`: independent Host review GO; 25 archive
  members, four Git bundles and 2,421 reconstructed source files replayed, with
  all seven originals unchanged. The [retention index](evidence/title-historical-source-retention-20261220.index.json)
  SHA-256 is `fbcaa558bde91a2a819edbf52887d6e38c3446a77a1131941b2cf01b8ff61a26`;
  its [bounded source archive](evidence/title-historical-source-retention-20261220.tar.gz)
  SHA-256 is `5ca370352f70d0c88e8016b074dba8f05569c35f16bd89811c886a133ffb7781`.
  Findings 7/12 correct pointers, 15/17 retain exact Source 2/15 inputs, 32
  retains exact Source 13 inputs while rejecting the ancestry premise, 44
  retains template input/provenance bytes, 57 member identities and six exits,
  and 62 retains the exact hashed watcher prefix. Archival validation does not
  rerun or upgrade the historical campaigns.
- Docs `04f729e`: lint and spelling passed; full `docs:protocol:check` completed with nine passing tests. Finding 53 is addressed by the current migration guide's contextual navigation note; bound historical TXT bytes are unchanged.

For finding 32, ancestry verification rejects the non-ancestor-base premise;
the missing retained-input part is valid. The evidence owner retained those
exact historical inputs rather than changing their hashes to current source.
The retained evidence checkpoint is now frozen at `0f03970`; no final joined
execution is inferred from archival verification.

## Frozen evidence and remaining delivery gates

Source 25's canonical closed inventory contains 485 inputs, digest
`sha256:4dfec8b4821cdba94425f7303858a9a993e9f0789aed6cf47f5e7edbbeafd998`.
The retained index SHA-256 is
`3b15b8a4dbcc7a698f3d791c5b607969e67cc620a8a229ffa3a18bc14caccbaf`;
its 87-member bounded archive SHA-256 is
`9d0f4c09cf973680581f7bb9eb5bef160f9daaa12e8545a2b41dfcb5f833f796`.
These bind actual archive bytes and report pointers. Planner
P1–P8 retain their separate owner receipt `eb056765…`; the Source 25 artifact
campaign does not claim to rerun that suite. The signed Wasm-assets receipt
`c7e48ae8…` used the older Node archive `097cb149…`; historical CI Source 24
qualification is also separate. Neither is a Source 25 final-archive CI claim.

Root recorded resolution, after review GO, of the remaining findings
2, 7, 12, 15, 17, 31, 32, 34, 44, 53, 57, 61 and 62 at `143dfc64…`.
No comments accompanied that operation. This document itself performs no
GitHub comment or resolution action and preserves the scoped dispositions.

[Source 25 producer 50659807558](https://github.com/agent-teams-ai/extension-foundation/actions/runs/50659807558)
is a separate CI observation. Merge and admission decisions must use
[PR #113's current checks](https://github.com/agent-teams-ai/extension-foundation/pull/113/checks)
and exact candidate provenance; this ledger does not predict their outcome.
These documentation-only updates are outside the 485 closed source inputs and
do not claim a new functional campaign. No npm publication, stable SPI or
production Host adoption is claimed. Revisit affected results when their
qualified bytes change; historical hashes and snapshots remain unchanged.
