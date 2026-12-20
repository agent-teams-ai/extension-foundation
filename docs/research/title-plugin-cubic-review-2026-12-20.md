---
id: research.title-plugin-cubic-review-2026-12-20
type: research
status: active
owner: architecture
summary: Disposition of 95 review findings with source checkpoints, scoped guarantees, manual verification and remaining delivery gates.
---

# Title plugin Cubic review, 2026-12-20

<!-- cspell:words PRRT EEXIST pubgrub multibyte uninspectable Nodef -->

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

## Round 2: Source 26 findings 63–95

Rows preserve the second review order. They do not inherit Source 25 qualification.
Unconfirmed owner dispositions remain pending; no new joined E2E or CI is claimed.

| Finding / thread | Reviewed source | Disposition and reviewed issue |
| --- | --- | --- |
| 63 / `PRRT_kwDOT3iDsc7Gu1gU` | [tests/qualification/artifact/title-failure-evidence.test.ts](../../tests/qualification/artifact/title-failure-evidence.test.ts) | Fixed — `98145b4` (Root review GO; strict types and three focused tests passed). Reviewed issue: This test creates a file symlink unconditionally, so the Windows qualification job can fail before exercising the implementation. |
| 64 / `PRRT_kwDOT3iDsc7Gu1gW` | [tests/qualification/artifact/title-failure-evidence.ts](../../tests/qualification/artifact/title-failure-evidence.ts) | Fixed — `98145b4` (Root review GO; strict types and three focused tests passed). Reviewed issue: The symlink check is vulnerable to a replacement race because `readFile(file, ...)` follows the path after `lstat` has returned. |
| 65 / `PRRT_kwDOT3iDsc7Gu1gX` | [tests/qualification/artifact/authoring-actions.ts](../../tests/qualification/artifact/authoring-actions.ts) | Fixed — `0b53f1e`. Reviewed issue: The hash-bound file check is vulnerable to a pathname race: a file can be replaced after `lstat` and before `readFile`, and the generated loader later imports that unchecked replacement. |
| 66 / `PRRT_kwDOT3iDsc7Gu1gZ` | [architecture/checks/source-safety.mjs](../../architecture/checks/source-safety.mjs) | Fixed — `cfe4457` (Foundation owner checkpoint). Reviewed issue: These exemptions trust an unresolved relative module name rather than the canonical helper implementation. |
| 67 / `PRRT_kwDOT3iDsc7Gu1gb` | [architecture/checks/source-safety.mjs](../../architecture/checks/source-safety.mjs) | Scoped — `cfe4457`: structural source classification, not a runtime safety proof for arbitrary hostile metadata objects or proxies. Reviewed issue: This allowance trusts `snapshotMetadata` without validating its argument, so a candidate-created Proxy can execute traps during the copier’s reflective reads while the source-safety gate treats the result as inert. |
| 68 / `PRRT_kwDOT3iDsc7Gu1gc` | [fixtures/extism-title-profile/README.md](../../fixtures/extism-title-profile/README.md) | Fixed — `98145b4` (Root review GO; strict types and three focused tests passed). Reviewed issue: The focused command cannot reconcile a failed or uncertain build from its retained attempt record before retrying. |
| 69 / `PRRT_kwDOT3iDsc7Gu1gd` | [packages/README.md](../../packages/README.md) | Fixed — `503cbfb`. Reviewed issue: The title-profile tool output does not record author-tool-call or fact-byte measurements as documented; its `--title-profile` path serializes the result without a measurement object. |
| 70 / `PRRT_kwDOT3iDsc7Gu1gk` | [fixtures/composed-review-consumer/qualification/title-chain-consumer.ts](../../fixtures/composed-review-consumer/qualification/title-chain-consumer.ts) | Fixed — `515dd29`. Reviewed issue: The external host is not protected by a `finally`, so a native invocation or assertion failure in the external-only campaign bypasses `externalHost.close()` and can leave LMU ownership and cleanup debt behind. |
| 71 / `PRRT_kwDOT3iDsc7Gu1gl` | [fixtures/pubgrub-wasm-spike/ts/corpus.ts](../../fixtures/pubgrub-wasm-spike/ts/corpus.ts) | Fixed — `b8c2666` (CMS and Root review GO); fresh joined/authenticated qualification remains separate. Reviewed issue: This new owner-point scenario does not verify the point contract it introduces; the required `T` dependency alone satisfies the expected entry list. |
| 72 / `PRRT_kwDOT3iDsc7Gu1gn` | [packages/artifact-planner/src/features/artifact-planning/planner.ts](../../packages/artifact-planner/src/features/artifact-planning/planner.ts) | Fixed — `b8c2666` (CMS and Root review GO); fresh joined/authenticated qualification remains separate. Reviewed issue: Validate the host operation collection before constructing the `Set`; malformed point inventories currently escape `plan` as an exception rather than producing a bounded refusal. |
| 73 / `PRRT_kwDOT3iDsc7Gu1gq` | [tests/qualification/artifact/title-authoring-cli.ts](../../tests/qualification/artifact/title-authoring-cli.ts) | Fixed — `0b53f1e`. Reviewed issue: The integrity/input refusal path omits `measurement.factBytes`, although every normal tool result and the authoring guide promise this measurement. |
| 74 / `PRRT_kwDOT3iDsc7Gu1gs` | [tests/qualification/artifact/title-failure-evidence.test.ts](../../tests/qualification/artifact/title-failure-evidence.test.ts) | Fixed — `98145b4` (Root review GO; strict types and three focused tests passed). Reviewed issue: This fixture never exercises the claimed bound because it has only three entries. |
| 75 / `PRRT_kwDOT3iDsc7Gu1gt` | [tests/qualification/artifact/title-failure-evidence.ts](../../tests/qualification/artifact/title-failure-evidence.ts) | Fixed — `98145b4` (Root review GO; strict types and three focused tests passed). Reviewed issue: The scratch-directory check validates only a string suffix, so a directory such as `not-title-${value.operationId}` is accepted and emitted as trusted cleanup evidence. |
| 76 / `PRRT_kwDOT3iDsc7Gu1gv` | [tests/qualification/artifact/authoring-actions.ts](../../tests/qualification/artifact/authoring-actions.ts) | Fixed — `0b53f1e`. Reviewed issue: The result guard allows an incomplete successful outcome to be reported as an update. |
| 77 / `PRRT_kwDOT3iDsc7Gu1gw` | [architecture/checks/plugin-qualification/input-map.ts](../../architecture/checks/plugin-qualification/input-map.ts) | Fixed — `1306a09`. Reviewed issue: `titleNativeFiles` omits the maintained title entrypoint tests, so changes to either test select every profile instead of only the native title campaign. |
| 78 / `PRRT_kwDOT3iDsc7Gu1gx` | [fixtures/composed-review-consumer/qualification/title-authoring-driver.ts](../../fixtures/composed-review-consumer/qualification/title-authoring-driver.ts) | Fixed — `23df9c2` (cold-author owner checkpoint). Reviewed issue: `createTitleAuthoringRuntime` silently ignores `runFile`'s command argument, so a caller can request one executable while the adapter runs the configured Docker binary. |
| 79 / `PRRT_kwDOT3iDsc7Gu1gy` | [fixtures/composed-review-consumer/qualification/title-provider-removal.ts](../../fixtures/composed-review-consumer/qualification/title-provider-removal.ts) | Fixed — `e4aa79c`. Reviewed issue: The live-removal proof is disconnected from the planner result: `/off` selects `prepareOptionalAbsent` regardless of `optionalAfter.pointBindings`, so a regression in planner-to-runtime binding propagation could still pass this qualification. |
| 80 / `PRRT_kwDOT3iDsc7Gu1gz` | [packages/artifact-planner/src/features/artifact-planning/planner.ts](../../packages/artifact-planner/src/features/artifact-planning/planner.ts) | Fixed — `b8c2666` (CMS and Root review GO); fresh joined/authenticated qualification remains separate. Reviewed issue: The v3 manifest parser accepts arbitrary operation names, so a release can plan a point contract outside Core’s four supported operations. |
| 81 / `PRRT_kwDOT3iDsc7Gu1g0` | [architecture/checks/plugin-qualification/input-map.ts](../../architecture/checks/plugin-qualification/input-map.ts) | Fixed — `1306a09`. Reviewed issue: The C6 provider-removal inputs are missing from `titleNativeFiles`, so changing any of them falls through to the conservative all-profile selection. |
| 82 / `PRRT_kwDOT3iDsc7Gu1g2` | [fixtures/composed-review-consumer/title-authoring-session.ts](../../fixtures/composed-review-consumer/title-authoring-session.ts) | Fixed — `0b53f1e / a82cc75`. Reviewed issue: `published-metadata-mismatch` is a failed preparation, but this branch leaves `preparationInvalidated` false. |
| 83 / `PRRT_kwDOT3iDsc7Gu1g5` | [fixtures/composed-review-consumer/title-host-journey.ts](../../fixtures/composed-review-consumer/title-host-journey.ts) | Fixed — `515dd29`. Reviewed issue: `refusalsBeforeRead` mixes refusal codes with scenario names, making the qualification report ambiguous and impossible to consume as outcome codes. |
| 84 / `PRRT_kwDOT3iDsc7Gu1g7` | [fixtures/composed-review-consumer/title-host-journey.ts](../../fixtures/composed-review-consumer/title-host-journey.ts) | Fixed — `515dd29`. Reviewed issue: These controls do not exercise the conditions they report: a binding bug for audience, recipient, profile, or destination could pass unchanged. |
| 85 / `PRRT_kwDOT3iDsc7Gu1g-` | [fixtures/composed-review-consumer/title-host-journey.ts](../../fixtures/composed-review-consumer/title-host-journey.ts) | Fixed — `515dd29`. Reviewed issue: This emulated owner receiver does not independently validate the captured user, workspace, document, or revision before recording a display. |
| 86 / `PRRT_kwDOT3iDsc7Gu1hB` | [fixtures/composed-review-consumer/title-authoring-session.ts](../../fixtures/composed-review-consumer/title-authoring-session.ts) | Fixed — `0b53f1e / a82cc75`. Reviewed issue: `session.close()` does not wait for in-flight `coordinate()` commands, so direct callers can close the host and author directory while publication or trial work is still running. |
| 87 / `PRRT_kwDOT3iDsc7Gu1hG` | [fixtures/composed-review-consumer/qualification/title-provider-removal.ts](../../fixtures/composed-review-consumer/qualification/title-provider-removal.ts) | Fixed — `e4aa79c`. Reviewed issue: This provider-removal qualification unconditionally admits every candidate, so it cannot catch stale, foreign, or mismatched candidates before preparation. |
| 88 / `PRRT_kwDOT3iDsc7Gu1hJ` | [packages/artifact-planner/README.md](../../packages/artifact-planner/README.md) | Fixed — `503cbfb`. Reviewed issue: The v3 identity is a four-field tuple, but the following sentence still describes duplicates as a “pair.” Rename it to “complete tuple” so readers do not reject valid rows that share point and revision but use different data contracts. |
| 89 / `PRRT_kwDOT3iDsc7Gu1hO` | [packages/README.md](../../packages/README.md) | Fixed — `503cbfb`. Reviewed issue: Discovery does not return a freshness fact as documented; it returns the matched revision and rejects mismatches. |
| 90 / `PRRT_kwDOT3iDsc7Gu1hR` | [docs/research/evidence/title-test-source25-ci-20261220.index.json](../../docs/research/evidence/title-test-source25-ci-20261220.index.json) | Companion clarification — `503cbfb` (Root review GO); bound index/raw logs unchanged. Reviewed issue: This check summary is malformed as `Nodef37,356-byte`, obscuring whether `f37` is a digest or part of the text. |
| 91 / `PRRT_kwDOT3iDsc7Gu1hT` | [fixtures/composed-review-consumer/chain-review-controls.ts](../../fixtures/composed-review-consumer/chain-review-controls.ts) | Fixed — `1306a09`. Reviewed issue: Add this helper to the maintained `titleNativeFiles` input map; otherwise every edit to this title-only qualification control unnecessarily runs the registry and desktop qualification profiles. |
| 92 / `PRRT_kwDOT3iDsc7Gu1hW` | [tests/fixtures/packaged-artifact/title-rule-contract.ts](../../tests/fixtures/packaged-artifact/title-rule-contract.ts) | Fixed — `515dd29`. Reviewed issue: `headingMetadata` accepts objects whose `kind` comes from the prototype, so callers using this exported public validator can admit malformed metadata. |
| 93 / `PRRT_kwDOT3iDsc7Gu1ha` | [docs/architecture/feature-module-standard-profile.md](../../docs/architecture/feature-module-standard-profile.md) | Fixed — `e4aa79c`. Reviewed issue: This names a nonexistent evidence file, so readers cannot locate the snapshot-2 test output. |
| 94 / `PRRT_kwDOT3iDsc7Gu1hg` | [tests/qualification/artifact/authoring-kit-cli.ts](../../tests/qualification/artifact/authoring-kit-cli.ts) | Fixed — `23df9c2` (cold-author owner checkpoint). Reviewed issue: The new `--title-profile` mode is absent from the CLI’s `--help` output. |
| 95 / `PRRT_kwDOT3iDsc7Gu1hm` | [docs/research/evidence/title-test-source25-ci-20261220.index.json](../../docs/research/evidence/title-test-source25-ci-20261220.index.json) | Companion clarification — `503cbfb` (Root review GO); bound index/raw logs unchanged. Reviewed issue: `logs/collector.raw` contains `GITHUB_TOKEN`, but this index records zero credential patterns. |

### Round 2 checkpoints and remaining verification

The committed corrections now include `98145b4`, `cfe4457`, `23df9c2`,
`1306a09`, `4d887eb`, `e4aa79c`, `515dd29`, `0b53f1e` and `a82cc75`.
The `4d887eb` mapping classifies the captured-author-module producer inputs;
the author implementation itself is frozen in `0b53f1e`. Its owner reported
five focused checks and strict compilation passed with the fresh Core input.
Finding 65 is scoped to a trusted generated CLI capturing its public contract
and thin author IPC bytes, not broader same-UID isolation. The `a82cc75` driver
adds actual signed-session controls for findings 82/86; that source checkpoint
alone is not an executed joined result.

Findings 71/72/80 are committed in `b8c266645d9d320f05df44a846f659e3e0e66d3a`
after CMS and Root review GO. The focused coupled packed-Core receipt has
SHA-256 `4c3c712197bcdfefee8b1fe1101ba481e89d9f426e86f8fefe4300ec20140be1`:
29 Core tests, 24 planner tests, strict installed consumption, NodeNext/Bundler
negative probes and 89 Node Wasm corpus cases passed. The public Core operation
guard and planner runtime/type dependency change both package archives; older
Source 25 manual evidence and retained Source 26 CI do not qualify these bytes.

Caller correction `83084c16` includes Core in the joined planner archive cohort.
Minimal source-policy correction `8abbbbbfb` declares that existing package
edge, with CMS review GO and actual local/remote source-checker success (exit
zero). The provider owner separately reported strict 472-input compilation and
actual planner/LMU passive route/compatibility controls for `e4aa79c`; those
controls perform no native invocation or signature verification.

The Source 27 full campaign was not started. Source 28 passed typing, builds
and CMS, then failed on two forbidden-package diagnostics; obsolete push runs
were cancelled and supply no successful qualification. Those observations
remain distinct from the corrected source-checker result.

The manual Source 29 campaign on exact
`8abbbbbfb5ae85d48536c81c38747980926ff5f0` was still running at the preceding
ledger checkpoint; a complete manual pass had not yet been observed. Its separate
[authenticated producer 50671308039](https://github.com/agent-teams-ai/extension-foundation/actions/runs/50671308039),
job `156355775167`, failed planner Chromium qualification with
`portable-core-root-changed` at `browser.ts:41`. The old four-export Core root
whitelist omitted the new `isContributionOperation` export. The subsequent
exact test-oracle correction is recorded below; it does not change SDK bytes.

The failed producer is not a passed authenticated qualification, and the
independent manual main flow cannot substitute for it. Final candidate
lineage and current PR checks must establish each actual outcome; focused
checks and source commits are not substitutes.

### Manual Source 29 completion and Source 30 delivery gates

The manual Source 29 campaign on exact
`8abbbbbfb5ae85d48536c81c38747980926ff5f0` subsequently completed with exit
zero: 430,123.121204 ms for the main test and 430,127.440387 ms for its
Node process. These exclude preflight, packing and 13 preceding baselines.
Independent Host audit gave GO to the stage-scoped
mapping of all 38 criteria and the new Round 2 controls, including modeled
conditions, receiver checks, refusal codes, external lifecycle and actual
author-session controls for findings 82/86. These actual observations are
separate from the earlier `515dd29` policy-port rehearsal.

The shared title-chain driver aggregate is 121 native calls, including 64
owner-control calls (16 journey plus 48 race controls). Separate authoring,
history and cleanup drivers are excluded from that aggregate. Planner P1–P8,
package qualification and signed Wasm-assets capture retain their separate
receipts; the manual main campaign does not claim to rerun those suites.

Browser oracle correction `7e09fdc08e75f70c58cfd02d6d958e19beb9de77` passed
actual packed Chromium 158.0.8127.88 qualification, with two observed Worker
closures and unchanged SDK archives. Receipt prefix `a06fdc49` and CMS/Root
review GO bind this focused correction. The failed Source 29 producer remains
a failed historical observation, not a passed CI run.

Root subsequently recorded resolution of the 17 remaining reviewed Round 2
threads: 63, 64, 65, 67, 69, 72, 73, 74, 75, 76, 80, 88, 89, 90, 92, 94 and 95.
That review operation does not establish fresh final review state or admission.
The separate [Source 30 authenticated producer 50672081476](https://github.com/agent-teams-ai/extension-foundation/actions/runs/50672081476)
was still running at that historical checkpoint. Its observed completion is
recorded below. Final
review state, current PR checks, exact candidate lineage and delivery gates
remain required. No GitHub comment, resolution, push or publication is performed
by this ledger update.

### Observed Source 30 authenticated completion and metadata refresh

[Source 30 run 50672081476, attempt 1](https://github.com/agent-teams-ai/extension-foundation/actions/runs/50672081476)
subsequently completed successfully on exact
`7e09fdc08e75f70c58cfd02d6d958e19beb9de77`: producer job `156358188510`
and collector job `156364930524` both succeeded. Root observed watcher exit
zero and confirmed the result through a fresh provider API read. Five package
proofs and actual SDK archive manifests were checked, including the planner's
matching tested Core closure; no old npm Core fallback or equality to older
manual/CI archive bytes is assumed.

The actual closed inventory contains 486 inputs, digest
`sha256:531ff7054630ae9ce4321764ef563380d699e748c7033edd6af594c233b5e92c`;
the workflow digest is
`sha256:9e89a613141dac248fa6f74e767bf54acb0a631792cfd386603cad60104b469d`.
Independent Root/CMS review gave GO to the metadata candidate receipt SHA-256
`9e047830f52bd033798c76a3c5f5ee23ab92497ac86d4ad000afd764a8a1da48`
and six-file patch SHA-256
`3860837117e8aee414711812f302b2362de72ac4e379bfb9a6088d621e934c41`.
Root applied exactly those six metadata updates in `a5f0169` with owner identity
and normal hooks. This does not establish the subsequent normal online
admission check or current PR CI; those remain separate pending gates.

The separate manual Source 29 evidence is frozen in `c88e493`:
[manual index](evidence/title-test-post-review-snapshot29-20261220.index.json)
SHA-256 `4998cd9ae76c65d5135640c562247f89c2c63950b46713f1aa173d576137acee`;
[manual archive](evidence/title-test-post-review-snapshot29-20261220.tar.gz)
SHA-256 `f348273433d31033c28efee95b864c806480f60ad9b6fb30c72d77b4e4c9b8dc`.
That checkpoint preserves its then-pending CI scope; it is not rewritten to
claim the later authenticated result. The separate Source 30 [canonical CI index](evidence/title-test-source30-ci-20261220.index.json)
SHA-256 is `9351ea51e98e081d4bc17834bfc3a5af04b5d5473ca73a028c4584e4a6541191`;
its [14-member archive](evidence/title-test-source30-ci-20261220.tar.gz)
SHA-256 is `1c98bb5d1f5f0daf9929c2cf682fc7dcc2b8d0f26bd7f43392b2cd47d7823b04`. Current PR checks and candidate provenance, rather than a
prediction in this ledger, govern remaining admission and merge decisions.
No future CI success, merge, push, publication or production adoption is claimed.

### Companion clarification for the historical Source 25 CI index

The [bound CI index](evidence/title-test-source25-ci-20261220.index.json)
SHA-256 remains `4cf75389a12a82a187dc005902f0a81975fcc45fd9ce47f1f5b85793686e8e93`.
Its [archive](evidence/title-test-source25-ci-20261220.tar.gz) SHA-256 remains
`b9a4110b2f56c84e9ebb9965e3ec0b0139c911a710e53886ae6888e690c1afef`.
For finding 90, the compressed historical phrase `Nodef37,356-byte` means:
final Node artifact archive, 356-byte module, two detached assets and empty
staging. This companion clarifies readability without changing hash-bound text.

For finding 95, a read-only recount of the unchanged 14-member archive found
one literal `GITHUB_TOKEN` variable-name marker and one masked assignment marker
(`GITHUB_TOKEN: ***`), both in `logs/collector.raw`. The name and mask are not
credential values. `credentialPatterns: 0` records zero matches to the original
inspection recognizer: private-key headers, long bearer tokens and two GitHub
token formats. Recounting with that same recognizer also returned zero. It does
not mean zero credential-related variable names or prove absence of every secret
class. No unmasked credential value is exposed by this marker; no raw log or
bound index is redacted or rewritten for this clarification.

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
