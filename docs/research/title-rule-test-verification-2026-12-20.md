---
id: research.title-rule-test-verification-2026-12-20
type: research
status: active
owner: architecture
summary: Retains bounded native receipts and current plugin acceptance coverage while joined browser and durable consumer qualification remain distinct.
---

# Title rule TEST verification, 2026-12-20

## Scope and current state

This is the evidence record for the December 20 TEST title-rule delivery under
[ADR-0021](../decisions/0021-release-bound-point-compatibility-and-core-api-migration.md)
and [ADR-0022](../decisions/0022-complete-point-binding-and-author-snapshot-semantics.md).
The [delivery plan](../architecture/plugin-delivery-plan.md#point-compatibility-successor-2026-12-20)
remains the current work ledger. This record distinguishes implementation,
bounded executed checks and the outstanding joined acceptance. It admits no
production Host, real user data, public stable SPI or production execution.

At this checkpoint:

- Core/planner contracts and the opted-in inert Wasm capture route are
  implemented. The final API approval fingerprints are bound to accepted ADRs.
- The remote snapshot-2 qualification log reports 290 passed, zero failed or
  skipped. Core packed qualification separately passed five strict installed
  consumers and the retained published schema-2 replay. These checks establish
  their named boundaries; they do not execute the new browser journey.
- The maintained native TEST profile and signed native chain retain their
  distinct receipts below. The later snapshot-13 artifact campaign completed
  the actual PostgreSQL, native, Chromium and legacy gates. A separate cold
  author then completed one public update after private owner approval.
  Snapshot 15 also passed its named recovery and owner controls before a C6
  plan failure stopped that enclosing run. The matrix retains the exact limits.
- This candidate is not published and is not adopted by a production product.
  The consumer repository is `typescript-backend-template`; an installed
  candidate test is distinct from its permanent released dependency migration.

The five upstream pins were rechecked unchanged at this handoff by the
integration owner. That comparison does not qualify arbitrary future upstream
main commits or replace the retained CMS pin evidence and rejecting checks.
No new module or lifecycle manager is introduced.

## Exact maintained native receipt

The retained [receipt](evidence/title-runtime-maintained-20261220.receipt.json)
is byte-identical to the remote result at
`run-test/maintained-v1/result/receipt.json` under the assigned disposable TEST
root. The receipt hash was checked both locally and remotely:

| Subject | Exact identity |
| --- | --- |
| Receipt SHA-256 | `e19b2fad98b236438cdd75f401dfe5e24add35bcaea67f71acd7963a04b16aff` |
| Profile / target | `extism-title-rule-test-v1` / `wasm32/extism-v1` |
| Bound source digest | `sha256:aed434be0c4bf431369daf7ed936bf68a6362b1182aa67975170a79b5e0b8f3c` |
| Container image | `sha256:8cd3e916198f8f22f9aaa3f6098da8c10d68c9483451b9ef3e8394358e5a3b6c` |
| Runtime adapter | `sha256:7c5f6d7a0af849e300c97d029803c9f7a311e15973d63f7ea7ae84314b3804a5` |
| Tool runtime | Node `v26.12.1` |

The receipt binds twelve source inputs, including Cargo/toolchain/container
files, compiler, worker, preflight/runtime and the unchanged native profile.
It records four compiled guest modules, with separate module hashes and sizes.
The maintained reproduction owner is
[`tests/qualification/title-runtime.ts`](../../tests/qualification/title-runtime.ts)
and `pnpm qualification:title-runtime:check`. Run it in the qualified Linux
Docker environment; it is not a portable local-only check.

Recorded controls include fuel exhaustion, compiler and runtime deadlines,
source/module size refusals, unsupported include refusal, and memory exhaustion
with observed OOM exit 137. Compiler-boundary observations record denied file
access, absent Host environment and denied loopback canary access; the canary
received zero compiler requests. Physical cancellation records exit 137.

The cleanup fault was injected while the owned container was observed running.
The caller retained its exact cleanup obligation, recovered it in a fresh
context, observed exit 137 and completed cleanup without retrying the business
operation. The receipt states `recoveryBusinessRetry: false` and
`allOwnedResourcesClosed: true`. This is recovery of the selected caller-owned
container obligation, not proof of daemon-hang recovery or a complete Host
process-crash campaign. No production authority follows from a synthetic
network/file canary or a successful TEST.

## Joined native chain receipt, snapshot 11

The retained [native-chain receipt](evidence/title-native-chain-snapshot11-20261220.receipt.json)
records the actual signed three-publisher Wasm chain through EF, GM and LMU in
the existing TEST Host. Its [source snapshot manifest](evidence/title-native-chain-snapshot11-20261220.manifest.json)
retains the source inputs, including the exact lifecycle assertions. Neither
file contains signing keys, private driver configuration or user documents.

| Subject | Exact identity or observation |
| --- | --- |
| Native-chain receipt SHA-256 | `bf8769c8c913fef988d0e4abf298388ad9505c5e82f26cc54b00eca71aa02318` |
| Source manifest SHA-256 | `9d1ad30b9c24a83a35d5612283d32406c0f930ec05b7068b6be31a7d7d8e0490` |
| Post-run census SHA-256 | `5259608c83bdf603ffc930f62da988175f2d624c8c2682496ddf7a70755ab6b4` |
| Source base / retained changes | `1ddb5d1b4808fef462b8efaa8f512f42092102ce` plus the manifest-bound patch and untracked inputs |
| Lifecycle source SHA-256 | `993e55860bd448fd3ab0b4144879e20f1d1e95bbc4c8a9d1af29af2dc20a228c` |
| Profile / target | `TEST/isolated-three-publisher-title-chain` / `wasm32/extism-v1` |
| Useful native calls | 35; four distinct executed module digests retained in the receipt |
| Generations | `TEST/title-A`, `TEST/title-B`, `TEST/title-C` |

A was paused after its first actual native guest and before its remaining
captured guests. B published while A remained held. A then completed using its
old cohort, its private result was suppressed, and the independent builtin-only
sibling retained its independently expected empty finding list. The run closed
and bootstrapped B again in the **same process**. It restored A's retained bytes under
new generation C without restoring revoked consent, and rejected disabled work
before reading a title or starting another native guest. Required-provider
withdrawal refused separately; it did not remove the independent sibling.
The lifecycle receipt reports `status: passed` and `privateDisplays: 0`.

The retained [post-run census](evidence/title-native-chain-snapshot11-20261220.census.json),
observed at `2026-12-20T12:32:27.488752+00:00`, binds the journey and source
manifest hashes, all 35 parsed settled-record hashes, and exact zero counts for
pending obligations, native containers and staging entries. The compact journey
receipt separately retains 35 calls and complete, settled, debt-free cleanup
projections. Pair these observations with the [maintained RUN receipt](evidence/title-runtime-maintained-20261220.receipt.json)
for physical execution, cancellation and cleanup controls of the named runtime
adapter. A settled Promise or an LMU cleanup projection alone does not prove
physical disposal. The receipt's `conformance.nativeExecution: not-exercised`
labels its separate passive GM conformance subsection; the top-level 35 native
calls and lifecycle subsection are the executed native-chain observations.

This is not a browser receipt, a cold operating-system-process restart, durable
personal-attempt recovery or independent author acceptance. The enclosing parent
run later failed a history-Host cold-driver TypeScript check; browser, KIT and R3
had not run. Archive/cohort closure, those lanes and the remaining acceptance
criteria still require their own successful evidence. No production adoption,
public stable SPI or completion of all 38 criteria follows from this run.

## Joined artifact campaign, snapshot 13

The integration owner observed a successful artifact campaign in 363.9 seconds.
The [whitelisted report archive](evidence/title-test-campaign-snapshot13-20261220.tar.gz)
retains five campaign reports and the separate cold author's source, metadata,
measurements, command log, update receipt, owner observations, approval and
cleanup. The [member index](evidence/title-test-campaign-snapshot13-20261220.index.json)
records the exact 19 members and their hashes. The
[source-13 manifest](evidence/title-test-campaign-snapshot13-20261220.manifest.json)
binds the campaign source. Raw kits, public bridge implementation, capability
files, private configuration, nonces and authorization values are excluded.
All retained JSON/JSONL was parsed and inspected for credential-bearing keys
and private-key/Bearer patterns before retention.

| Evidence | SHA-256 |
| --- | --- |
| Whitelist archive | `d8a6faf829676e9d52614a858b1b2627e942d730d1020ba2e9bef3700cada161` |
| Source-13 manifest | `390e030035029031ba7465870052825ea82714f2781048cc37a9d52c0df7f966` |
| Member index | `02b4a38da6851c682affd738d51386048fe791c474292063fc7b967beff2b392` |
| `isolated-title-journey.json` | `e223cdfa806764a20751a066a305bcce9c9e87d1316eecef4dcbff6484c408a1` |
| `candidate-author-journey.json` | `807014634b8f4525eed46c9bd7fa22f16d24ef8cc0b5a7e80ef63a53e56edd22` |
| `title-recent-history.json` | `8a6f192ba3bac15318d34e8c57b25769c3748116cf1525c77198af8a31459d7d` |
| `project-review-journey.json` | `24f6dd0216b1ab38bc05621a64a72c9bb70e6248bfc30f463b08559fcd65126f` |
| `authoring-kit-producer.json` | `49299c120440d00b9acf50c68058917e61a8cdfa5e3947ef2edc4496dc4379dc` |

The native title cohort used LMU 0.5.0, archive digest
`d871f414d3ea140a7066a918b9e7f0cae469362ffde96a7a672ad624dda024ad`.
Its candidate EF Core, Node Artifact and Artifact Planner archives respectively
have digests `39e750d9c20fc7afa195085ba2eef176ec4a4f917c91f6d5882beefcada8c4b4`,
`097cb1499190bab6fb59cba56df3716f49341ab36f0290e73abd191e125d8997`
and `a6dc6fec412af83357912e9f65e21ac4a9c825c1078b12d8616d95ed6afd5401`.
These are the retained candidate bytes, not a claim of publication or permanent
consumer migration. The report binds the same maintained RUN receipt, image,
native source and runtime adapter identified above. Fresh signed artifact
coordinates in snapshot 13 remain separate from snapshot 11's historical set.

Executed observations include:

- The signed native chain repeated 35 actual guest calls, held A between guests
  across B, completed the captured A cohort, suppressed its old private result,
  preserved the builtin-only sibling and restored retained bytes under new C.
- Actual Chromium received the recorded bundle, used the same real backend,
  read one field per explicit click, hid the other user's panel, rejected stale
  commands before reads and sent zero incompatible commands. Hiding preserved
  consent. Malicious markup was rejected without external requests; plain
  command text dispatched zero commands. The open page adopted the new rule
  without reload, and close detached handlers and suppressed a late response.
- B's exact plan, three completed synthetic trials and separate expected control
  were shown before the owner clicked confirmation. Public updates refused as
  `preview-required`, `successful-trial-required` and then
  `owner-confirmation-required`. Only private owner approval enabled the actual
  public CLI update. A separate native observation changed
  `[BUG] (A) Empty title` from fits to a remark for the scripted two-byte rule.
- The owner cancellation bridge refused pre-aborted work without a native
  launch, observed cancellation between actual guest calls, kept the observer
  pending until the actual terminal result, refused author-role cancellation
  and removed invocation controllers. This complements the maintained RUN
  receipt's physical cancellation controls; transport cancellation is not
  reported as physical process termination.
- PostgreSQL campaigns interrupted a reserved personal attempt with SIGKILL,
  restarted without repeating the update, rejected revocation before CAS and
  denied title reads after a committed-but-revoked publication and cold restart.
  Lost-acknowledgement readback and partial independent-domain rollout retained
  actual state and borrowed data. These are the project adapter's named cases.
- Separate native title processes exercised recent-history count pressure and
  byte pressure, read old originals as unknown, refused stale/spent attempts
  with zero repeated effects, retained the current head and performed useful
  work after restart. The byte case exceeded its calibrated limit by one byte
  while remaining below the count limit. Borrowed data survived and native
  obligations were empty after closure.

### Independent cold author

The archived campaign's scripted author still says `independentWriter: pending`;
that immutable report is not rewritten. The later, separate `fork-none` author
used the public packet without Host source and completed one public update only
after the integration owner supplied private approval. Its retained WAT digest
is `3d9fff520f90ea4f2c75581c078f77e18e6b8b4f22d200f1b2e9cc41613bb2e6`;
metadata digest is `a80a7ff30422ca2ebd18080f06b9b6ae6dd65b783cb7b53d7814d2dc651f4f2a`.
The admitted generation is
`TEST/author-3ce0bc5eea8a065515838657cf3461ce78b8f179c092ebc4b0a7e1a81152fb8d`.
The public update receipt's SHA-256 is
`3ba869a1ae1bfd821165e772dff14642584f8f0ce917c3f3d80b06e291558a75`.

The author's measurements record nine distinct public files and 43,483 bytes,
nine CLI calls including one unsupported help call, and 6,213 output bytes.
They record zero source-policy fixes and one tooling fix. Model token usage
and elapsed model time are unknown; no throughput claim is inferred.
The integration owner's separate actual native observations, after approval,
confirmed all five inputs below. The three-case public trial is not represented
as having tested the extra two cases.

| Synthetic title | Independent rule result |
| --- | --- |
| `[BUG] (UI) Empty title` | fits |
| `[BUG] Empty title` | remark |
| `Empty title` | fits |
| `[BUG] () Empty title` | remark |
| `[BUG] (A) Empty title` | fits |

This independent rule requires a nonempty component; it is not the scripted
campaign's stricter two-byte variant. The retained owner observations identify
the actual head and artifact set. Cleanup reports driver, publisher, registry,
compiler and native scopes closed, with complete, settled, debt-free driver
cleanup; the owner observed normal process exit zero. Physical runtime controls
remain paired with the maintained RUN evidence, not inferred from that exit.

### Assertions not supplied by these receipts

The successful artifact campaign does not make all 38 criteria complete.
In particular, the executed browser report does not assert two same-revision
requests completing in reverse order, or document/user/tab/permission ABA
changes during calculation (C5). The additional owner-fact journey helpers for
administrator suspend/lift and delete/reinstall identity have no executed result
in these retained reports (D8 and the remaining C6/S7 cases). Cleanup projection
controls explicitly do not establish separate hanging, explicit-debt and
LMU cleanup failures that disallow retry across process restart (R6).
Corrupted/incompatible saved bytes or data and interruption during actual
installation deletion remain separate missing controls (R7/R8). The remaining
planner rows below also retain their narrower outstanding assertions. SCALE,
production adoption, publication and permanent TEMPLATE migration are separate;
this record does not close them by inference.

## Follow-on controls, snapshot 15

This campaign passed its named owner and recovery controls, then failed at C6's
initial plan (`refused` instead of `planned`). Its original enclosing test
remained failed after 243,432 ms; newer KIT D1/D9 checks were not reached.
Snapshot 13 and the separate independent author evidence remain unchanged.

The [controls archive](evidence/title-test-controls-snapshot15-20261220.tar.gz),
[member index](evidence/title-test-controls-snapshot15-20261220.index.json) and
[source manifest](evidence/title-test-controls-snapshot15-20261220.manifest.json)
retain three exact reports and the original failed log. JSON and log contents
were inspected; private configuration, raw kits, capabilities and nonces are
excluded. No source commit was amended.

| Evidence | SHA-256 |
| --- | --- |
| Archive | `cb35ed23cc206fb95e78148a98f38bff7231b5f15044c402ee2d1555e2ea4bd3` |
| Manifest | `9be7f74aa7eb4b36e48bc9b3e5697b369040097f107f6bdf79fb3afdf3fd68af` |
| Index | `16d13954900304cb929ecfc5fda07d8f56700cf8c37e8fbdeaa80b6f9cbc78c1` |
| Recent history / recovery | `47a32e238de2a33c24efc36ee7dbc6a048f3862dc72fa98d176022b0386df6ee` |
| R6 cleanup / restart | `71d5b86a75e1020926bbbeed9b3f7320438a2be005158151794d53609642eb4c` |
| Native owner controls | `0aaec7d7480b68bca77481861d9251b102d9de493828f39836192b208456a57b` |
| Failed campaign log | `59da7e41eb8e4082acec400943300c0c482044bbeac7393dee51df68a9ff4dbc` |

The chain records 99 native guest calls: 16 for six owner-journey invocations,
48 for twelve delivery-race invocations, plus the earlier lifecycle controls.
Two current race displays survived; older delivery, changed user/workspace,
document/revision, revoked then renewed consent, and actor ABA were suppressed.
Budget refusal preceded reads. Admin suspend/lift did not restore consent; settings
survived and a new synthetic installation ID rejected old consent. Cleanup was
complete, settled and debt-free, with borrowed data preserved. These controlled
pauses wrap real native results; they do not prove killing a still-running guest
or a separate browser tab-switch case.

R6 retained the original process's `title.cleanup-unknown` and ownership debt
while its exact container was observed running. The original LMU report remains
`complete: false`, `settled: false`. A different process recovered that obligation
using the same PostgreSQL head and digest, with no business retry. Fresh
confirmation preceded subsequent useful work. Recovery cleanup was complete,
settled and debt-free; borrowed data survived. This does not rewrite the
original failed report or claim an SDK patch. It supplies this actual debt and
recovery case, not every possible hanging or failed-cleanup variant.

R7 corrupt-candidate and incompatible-schema cases refused with zero
preparations, native calls, title reads and effects, and no fallback. Their
errors were `Invalid candidate description` and
`Unsupported durable authority schema`. Both also retained unresolved store
acquisition: `The PostgreSQL store still owns domain sessions`,
`processLossRequired: true`, `cleanupComplete: false`. The wrapper observed
SIGKILL of each exact owned worker, release of its flock, and unchanged injected
storage and borrowed data. This is parser refusal plus observed process loss,
**not graceful cleanup**, a repaired acquisition or an SDK change.

R8 stopped after durable disable and before consent revoke. Cold reopen rejected
the old click at disabled ingress with zero preparations, native calls, reads
and effects. Saved consent stayed confirmed and unspent because admission never
reached it. A new domain/installation rejected the old click as `stale-basis`,
old consent as `consent-unavailable`, and changed authority/configuration as
`stale-basis`, with zero native calls, reads and effects. **Physical deletion is
not implemented.** This proves persisted ingress closure and identity separation,
not a completed uninstall or successful C6 provider removal.

## Historical evidence remains separate

The [historical RUN evidence archive](evidence/title-runtime-historical-20261220.tar.gz)
has SHA-256
`3992b792e4552f601fc67e62d20aadb35c49c5fe005df85e227e08e98e60dc5f`.
It retains the earlier probe, fifteen-control campaign, compiler boundary and
cleanup-recovery work. Its former image/source identities are historical; they
must not be substituted for the maintained receipt above or counted as another
execution of the current source. The original immutable archives, accepted ADR
bytes and published schema-2 carrier evidence are not rewritten.

## Acceptance coverage and remaining joined checks

The owner acceptance packet defines 38 criteria: P1–P8, S1–S7, C1–C6, D1–D9
and R1–R8. Names in that packet are semantic criteria rather than new public
API types. The rows below are the current bounded mapping; "pending" does not
mean unsupported, and source presence does not mean executed. Remaining work
stays with the existing lanes and delivery plan, not a second registry.

| ID | Present evidence and exact remaining boundary | Owner |
| --- | --- | --- |
| P1 | Snapshot 13 selects and executes the signed three-publisher transitive chain on retained candidate archives; no production installation is claimed | PLAN / CHAIN |
| P2 | Host/plugin ownership and incompatible pinned owner reject in focused checks; repeat on signed selected bytes | PLAN / CHAIN |
| P3 | Alternative consumer requirements stay per version in focused planner tests; preserve discovery-order proof in installed run | PLAN / JOIN |
| P4 | Existing point-owners P1–P4 executable test covers reversed discovery, per-version multi-binding refusal and a provider satisfying every binding; final package-gate evidence is separate from the small signed Title profile | PLAN / JOIN |
| P5 | Snapshot 13 preserves builtin-only sibling without external rule; all signed omission-reason/forbidden-operation combinations are not separately retained | PLAN / CHAIN |
| P6 | Snapshot 13 signed artifacts and legacy preflight refusals execute with zero refusal effects; complete extra/missing/substituted signed-declaration campaign remains separate | JOIN / CHAIN |
| P7 | Snapshot 13 reopens native title state in fresh processes and refuses an altered project plan; route/owner substitution remains bounded by named controls | PLAN / JOIN |
| P8 | Existing point-budgets executable tests cover 256/257 requirements and exact 65,536 bytes/+1 with zero-turn refusal; retained installed SCALE receipt proves 200-root byte refusal, not 200-root support | PLAN / JOIN |
| S1 | Snapshot 13 Chromium showed exact B plan/conditions, three completed trials and separate expected control before confirmation | HOST / KIT |
| S2 | Snapshot 13 refuses preview/trial/owner-approval bypass; PG spent-consent controls and independent single approved update pass in their named scopes | HOST |
| S3 | Snapshot 13 PG reservation SIGKILL/restart performs zero repeated updates; storage failure refuses before effects | HOST / LMU |
| S4 | Snapshot 13 actual LMU publication, PG CAS/revocation and lost-ack readback execute; no single browser/database transaction is claimed | HOST / LMU |
| S5 | Snapshot 13 Chromium adopts useful B from the actual backend without reload | HOST / CHAIN |
| S6 | Snapshot 13 repeats native held A across B and full cleanup projections; physical controls remain the maintained RUN receipt | HOST / RUN |
| S7 | Snapshot 15 passes admin denial without restored consent and new-ID owner inputs plus actual PG durable-disable/reopen; physical deletion remains unimplemented | HOST |
| C1 | Snapshot 13 PG competing-tab policy makes one effect; stale author snapshot CAS rejects; two real browser installation races are not retained | HOST / LMU |
| C2 | Snapshot 13 PG spent-consent/unknown-original controls prevent replay; full browser duplicate-apply race is not retained | HOST |
| C3 | Snapshot 13 PG revoke-before-CAS rejects; post-commit revocation/cold restart read zero titles; native guest-boundary revoke passes | HOST / LMU |
| C4 | Snapshot 13 actual held A crosses B, completes captured cohort and suppresses old display; old browser commands refuse before reads | HOST / RUN |
| C5 | Snapshot 15 actual native owner controls pass reordered delivery and user/workspace/document/revision/grant/actor ABA suppression; separate tab-switch UI case is not claimed | HOST |
| C6 | Earlier required-provider refusal/sibling/hide pass; Source 15 new provider-removal campaign stops at initial plan refusal, so its full C6 result remains pending | HOST / CHAIN |
| D1 | Source 13 public author/owner approval evidence remains; Source 15 stops before newer private-field/foreign-draft denials, which remain execution pending | KIT |
| D2 | Maintained compiler receipt proves file/env/network canary refusals and include refusal; no arbitrary dependency profile admitted | RUN |
| D3 | Snapshot 13 other-user known/inaccessible and absent document requests return identical refusals with zero reads; broader scope cases remain policy-bounded | HOST |
| D4 | Snapshot 15 native owner delivery/context/revocation controls add to Source 13 browser one-field/read-zero refusals; pauses around actual results are not physical kill proof | HOST |
| D5 | Maintained runtime, signed native artifacts and hostile markup refusal execute; malformed native-result/display combinations are not separately retained | RUN / HOST |
| D6 | Snapshot 13 uses string-only native inputs and isolation; hostile parent/child privilege-transfer attempt is not separately retained | CHAIN / HOST |
| D7 | Snapshot 13 real-browser markup/effect denial, zero text-dispatched commands, safe projection and handler removal pass; foreign audit access remains outside that panel proof | KIT / HOST |
| D8 | Snapshot 15 actual native owner-input campaign passes suspend/lift without restored consent; this is TEST policy input, not production administrator/audit integration | HOST |
| D9 | Maintained isolation proof remains; Source 15 stops before newer unavailable-isolation/zero-fallback checks, still execution pending | RUN / HOST |
| R1 | Snapshot 13 actual PG reservation interruption/restart and zero repeated updates pass; storage-failure policy controls remain separately bounded | HOST / LMU |
| R2 | Snapshot 13 lost-ack canonical readback/process-death recovery pass; independent before-send/no-row transport loss is not separately identified | HOST / LMU |
| R3 | Snapshot 13 separate native processes pass count/byte pressure, unknown old originals and stale/spent attempts with zero repeated effects; current head stays useful | HOST / LMU / KIT |
| R4 | Snapshot 13 retained-byte new-generation rollback, stale snapshot CAS and old browser command refusal pass; failed B adoption is not separately retained | HOST |
| R5 | Maintained physical cancellation and snapshot 13 owner cancellation bridge pass; bridge abort is observed between guests, not inferred from fetch abort | RUN / HOST |
| R6 | Snapshot 15 actual container debt survives process loss and recovers on same PG head without business retry; original incomplete report retained, not every failure variant | RUN / HOST / LMU |
| R7 | Snapshot 15 parser refusal captures unresolved acquisition and cleanupComplete:false, exact owned SIGKILL/released flock/unchanged data; no graceful cleanup or SDK patch claim | HOST / LMU |
| R8 | Snapshot 15 interrupted durable-disable and new installation identity refuse old access/consent; physical deletion remains unimplemented | HOST / LMU |

The PostgreSQL policy control is
[`personal-title-policy-controls.ts`](../../fixtures/composed-review-consumer/qualification/personal-title-policy-controls.ts).
Its own result limits that part to policy; snapshot 13 separately retains the
actual project PostgreSQL and native title process campaigns. The installed chain driver is
[`title-chain-consumer.ts`](../../fixtures/composed-review-consumer/qualification/title-chain-consumer.ts);
the browser qualification is
[`title-panel-qualification.ts`](../../tests/qualification/artifact/title-panel-qualification.ts).
These are reproduction/source links. The retained snapshot-11 receipt qualifies its native-chain assertions; the
snapshot-13 archive additionally records executed browser and durable recovery
routes. Source links alone do not fill the missing matrix assertions.

Existing durable LMU tests remain their owning evidence, not a replacement
implementation here: PostgreSQL `lostIntent`, before/after-row late backend,
original receipt after lost acknowledgement, `incompleteCleanup` and
`processLoss`; bounded-history `assertRecentNoReplay` and
`exerciseRecentBytePressure`; disabled/stale ingress recovery. In particular,
process-loss evidence that refuses unresolved native custody must remain a
refusal, not be reported as automatic recovery.

Before closing the assigned journey, retain the final signed artifact/cohort
hashes, native receipt, browser observations, cold-process recovery result and
independent author context against the same candidate. Changed executable
inputs require the owning affected checks; a successful unrelated gate does
not fill a missing criterion. Publication and permanent consumer migration
remain separately observable outcomes.

## Bounded SCALE evidence and remaining controls

SCALE1 is separate from the useful three-publisher Title journey. Its targets
include two independently assembled Hosts, a large trusted-point inventory,
installed and active populations, connected graphs and measured update effects.
A compiler count, metadata count, release count and live provider count are
separate quantities. No API or signed-window budget is increased by this record.

| Surface | Current bounded observation or source check | Limit of the claim |
| --- | --- | --- |
| Installed author types | The packed Core campaign passed the 10, 64, 100 and 1,000 binding compilation cases. [`qualifyBindingScale`](../../tests/packaged-core.test.ts) emits independent owner-specific types and negative probes in groups of 16, with the 64 case using a group of 64; compilation uses `noEmit` and two samples. | This is installed-declaration/typechecking evidence, not admission of 1,000 runtime points or executable plugins. It does not measure two-project incremental rebuilding after private implementation and public contract changes. |
| One Core admission | [`points.test.ts`](../../packages/core/test/features/contributions/points.test.ts), [`revisions.test.ts`](../../packages/core/test/features/contributions/revisions.test.ts) and [`carrier.test.ts`](../../packages/core/test/features/contributions/carrier.test.ts) contain 64/65 point, binding, contribution and payload-boundary controls and exact refusal assertions. | The supported call has at most 64 trusted point descriptions and 64 total bindings. A single 500-point effective table is outside this profile; splitting one candidate into successful batches is not support. These source links alone are not new execution receipts. |
| Current planner byte boundary | The bounded planner probe accepted 151 contribution demands at 65,264 input bytes; demand 152 required 65,702 bytes and refused at the unchanged 65,536-byte ceiling. [`point-budgets.test.ts`](../../packages/artifact-planner/test/features/artifact-planning/point-budgets.test.ts) retains the exact-boundary/+1 and zero-turn refusal checks. | This probe has **two selected releases and two roots**. It is not evidence for 151 roots, 200 candidates or 200 connected roots. Its demand mix includes bound requirements and explicit omissions. |
| Signed candidate universe | The [existing scale profile](../architecture/plugin-delivery-plan.md#p15--scale-measurements-and-limits) and [ADR-0018](../decisions/0018-signed-bounded-catalog-candidates.md) retain 128 coverage rows, 128 release rows and 65,536 bytes. | A 200-root single signed window is unsupported under these limits. A smaller passing window, a synthetic planner input or paginated local winners cannot qualify that target. |
| Current Title sibling | [`title-chain-consumer.ts`](../../fixtures/composed-review-consumer/qualification/title-chain-consumer.ts) constructs a separate optional sibling with the existing Host helper; [`title-host-lifecycle.ts`](../../fixtures/composed-review-consumer/title-host-lifecycle.ts) checks useful sibling results during replacement and after disable. | This is a small independent-domain control. It does not count neighbor construction/restarts and does not establish 200 installed plugins, 200 active independent providers or a second independently assembled Host. |

The compiler and planner figures above are the bounded integration observations
available at this checkpoint. This source audit did not repeat their execution.
Final qualification retains their actual run receipts, exact candidate archives,
source revision, runtime/compiler, machine and samples together; source links
are reproduction routes, not substitute receipts. Two samples do not support a
meaningful p95 claim. The existing GM/LMU connected-entry witness also remains a
graph-construction result rather than proof of that many verified plugin artifacts.

### Executed existing-boundary experiment

The independent disposable TEST experiment used the actual snapshot-11 packed
public Core, planner and catalog archives. Frozen installation, strict TypeScript
7.0.2 compilation (`skipLibCheck: false`) and the emitted Node 26.12.1 program all
exited zero on Linux x64, using pnpm 11.20.0. Compiler implementation/declaration
inputs were checked to remain in this experiment's own installation; no Root
source or build was imported or modified. Host identity was verified as
`workers-fsn1-01`, machine ID `d856d40da5ad4e23b4f67773e5942842`.

The [retained packet](evidence/title-scale-bounds-20261220.tar.gz), SHA-256
`e7a8ee9f9c626c9f65b709e710b36672ba68359166af97125eb8a19e04143b39`,
contains the complete source, emitted program, package manifest/lock, exact
archives, compiler inventory and execution logs, result and source snapshot.
The separate [receipt](evidence/title-scale-bounds-20261220.receipt.json) has
SHA-256 `297952adb52d1f123b1b1954b2e960011a9623bba00a52c62c139006173fd8e2`.
The snapshot-11 source manifest hash is
`9d1ad30b9c24a83a35d5612283d32406c0f930ec05b7068b6be31a7d7d8e0490`;
experiment source hash is
`0589d7fd1540142716209807ddfabf36e76e18c97b02c68b5219d6ad6af1d5e2`.

| Packed package, version 0.1.0 | Exact archive SHA-256 |
| --- | --- |
| Core | `39e750d9c20fc7afa195085ba2eef176ec4a4f917c91f6d5882beefcada8c4b4` |
| Artifact planner | `a6dc6fec412af83357912e9f65e21ac4a9c825c1078b12d8616d95ed6afd5401` |
| Catalog | `b3c8a656679ffaa51fb436e4c0b3eb5ff194a1d9c5e8b7883dfee017e821e5b4` |

| Actual input and positive control | Executed result |
| --- | --- |
| 500 trusted point descriptions; 200 distinct complete candidate digests, each with two entries and 368–374 encoded bytes | Every candidate refused `invalid-owner-points`; zero payload-validator calls. The trusted point JSON projection was 48,391 bytes, excluding its executable validator functions. A small control with two effective points accepted both entries. |
| One valid candidate followed by a bad second entry under the two-point effective scope | Unknown point, missing point revision and forbidden operation separately returned `unknown-required-point`, `unsupported-required-point-revision` and `unsupported-point-operation`, with zero validator calls for each whole-batch refusal. |
| 200 requested roots sharing one dependency: 201 releases, 134,395 input bytes including the retained prior plan | `budget-exhausted`, details `["bytes"]`, zero solver turns. The positive two-root graph selected exactly three releases. The previous canonical plan and prior input remained byte-identical. |
| One portable catalog window with 200 coverage rows and 200 release rows: 56,892 bytes | `invalid-catalog`, below the 65,536-byte limit: the existing 128-row guards apply. A two-row catalog control passed; its checkpoint remained unchanged. This tests portable inert validation, not TUF signatures or a signed service. |

One final Node process measured 28.69 ms elapsed and 68,912 KiB peak RSS across
these controls. Those figures exclude installation and compilation, have one
sample and establish no median, p95 or broad performance target. The packet
preserves an earlier successful attempt that repeated the same candidate 200
times; the final source instead asserts 200 distinct candidate digests. It does
not count that earlier attempt as a second final workload sample.

The unchanged prior matcher result, planner canonical plan and catalog checkpoint
are **inert local state controls**. No plugin was activated, native executor was
started, production state was changed or physical-cleanup claim made. This
experiment closes the requested refusal observations at existing bounds, not
support for global 500-point admission, 200 connected roots or 200 active
providers. SCALE1's remaining runtime and independently assembled Host controls
below stay open.

### Smallest remaining executable checks

- Successful processing of 200 candidates under explicit bounded Host-owned
  point scopes remains separate from the executed 500-point refusals. Include
  one whole candidate with two feature-owned points and retain the full
  admission result. Record bounded per-candidate metadata work without claiming
  global 500-point admission. Supporting all 500 points in one effective table
  remains outside the current API; no new index is inferred.
- In two small independently wired installed projects, change private provider
  implementation and then a public contract revision. Retain actual rebuilt or
  emitted package sets, diagnostics, elapsed time and peak memory. The existing
  1,000-type `noEmit` campaign does not replace this rebuild discriminator.
- The exact 200-root shared-dependency refusal is now executed above. Successful
  connected support remains unsupported under the unchanged catalog and input
  bounds; it requires a separately owned format/budget decision and new evidence,
  rather than an increase to make this check pass. No paginated local winner or
  independent-domain decomposition proves a shared-constraint installation.
- Extend an existing Host campaign with separate counters for artifacts verified,
  modules loaded, factories constructed, useful calls and cleanup completion.
  Measure 200 installed artifacts with a small active subset separately from
  200 active independent providers. Independent small windows are valid only
  after proving no shared constraints; they cannot stand in for one connected
  installation plan. Replace one provider while holding an old call, require
  every unaffected neighbor's construction/restart delta to equal zero, and
  close every real resource. A shared-dependency replacement must instead match
  the independently expected affected closure.
- Assemble a second Host from installed public contracts without copying the
  first Host's construction helper, resolver or lifecycle implementation. Reuse
  EF, GM and LMU as their existing owners. Run the same contract and bounded
  replacement/cleanup cases, recording independent wiring and source identities.
  A second instance of `createProjectTitleHost` is not that evidence.

Until these controls have actual receipts, SCALE1 remains incomplete. Cold
startup, hot replacement and process restart require separate measurements;
performance claims retain graph shape, seed, repetitions, medians and peak
memory, with percentiles only when the sample count supports them.

## Compatibility and upstream freshness footer

This footer supersedes the earlier checkpoint's statement that all five upstream
heads were unchanged. The [fresh GitHub receipt](evidence/title-upstream-freshness-20261220.json)
has SHA-256 `ea194cd9ca6144df76f203c3c917abf8a6cb9323c4adf296ed73bb2fa9902093`.
It records authenticated API reads at `2026-12-20T13:29:03Z` and these exact main refs:

| Repository | Reverified main |
| --- | --- |
| Extension Foundation | `da5a3d667074336a64d62df70aa03d8f60c14400` |
| Get Modular | `276c5d68330c85a8217bea8ed3b2565c5915d5cc` |
| TypeScript Backend Template | `e2b7b45fd959da32a6dee8f30ea7cc781ed8660b` |
| Organization `.github` | `7657157ea89edd2dfc2ef858bd3764dce72d7f08` |
| Live Module Updates | `73ac6736488d8324955d77ae5f6665f96d17d5db` |

LMU advanced through [merged PR 89](https://github.com/agent-teams-ai/live-module-updates/pull/89).
The exact [base-to-main comparison](https://github.com/agent-teams-ai/live-module-updates/compare/5cab66e0859c92dc69ca7bb67685ae5e1f1ef555...73ac6736488d8324955d77ae5f6665f96d17d5db)
contains twenty changed files and **no `src/` delta**, including rename origins.
It changes TEST intake, evidence and development governance rather than the
public SDK implementation. The existing official LMU 0.5.0 runtime input thus
remains justified for this delivery; advancing the Git ref does not itself
require rebuilding that providing artifact. The accepted ADR-0023 bytes and
its exact runtime pin remain unchanged. This freshness observation does not
replace qualification of a future LMU runtime change.

### Node 24 against the same candidate archives

The [Node 24 receipt](evidence/title-node24-snapshot13-20261220.receipt.json)
has SHA-256 `0bb3bb82c3aafa777a2f6db511dbdf2ca17a40db79b518b50b7a0354f5a02827`.
It binds candidate source `1ddb5d1b4808fef462b8efaa8f512f42092102ce`,
producer Node 26.12.1 and consumer Node 24.22.3 with pnpm 11.20.0. No engine
waiver or producer rebuild was used. Catalog, Node-only planner, native
process/staging, packed artifact and Wasm route steps passed. The receipt
compares eight output archives byte-for-byte with their producer inputs and
separately records the Core archive hash
`39e750d9c20fc7afa195085ba2eef176ec4a4f917c91f6d5882beefcada8c4b4`.
It retains the exact individual archive and log digests.

The original artifact campaign exceeded its 300-second outer limit; its
[failed partial-route receipt](evidence/title-node24-partial-snapshot13-20261220.receipt.json)
remains retained with SHA-256
`98d26697226d7e5c949980da25af9159021101367468c4d4725c2c05d70883bd`.
The [explicit timeout delta](evidence/title-node24-timeout-snapshot13-20261220.json)
changes only that outer limit to 900 seconds; finite child deadlines and assertions
remain unchanged. The resulting artifact campaign passed in 379,702 ms, about
380 seconds. This is a bounded rerun with an explained deadline change, not a
claim that the original invocation passed. The Node 24 route explicitly did
**not request the Title TEST profile** or planner browser checks; it does not
qualify those profiles on Node 24.

### Template candidate trial and delivery limits

The [template trial receipt](evidence/title-template-candidate13-20261220.receipt.json)
has SHA-256 `99be61e6596706a436ae7f93c522a1742c6b4784396c31ec27c6573041b918a4`.
It records the unchanged template base above and a disposable candidate trial.
The signed plugin-author test passed. The first live command lacked its
prerequisite source build and failed; the built live route then passed twelve
tests. Both observations remain separate in the receipt.

The original `check` returned nonzero when its final renamed-copy `pnpm test`
hit the unchanged finite timeout. Only the native rename qualification was
retried, unchanged, and passed; successful signed author execution was not
repeated. **The original complete `check` is not reported as passed.** No
permanent unpublished archive pin, template-main change or production adoption
follows from this disposable trial. Publication and permanent consumer
promotion retain their separate delivery requirements.

Only the whitelisted JSON receipts are copied here; their hashes and referenced
original outcomes remain explicit. No SDK source or immutable decision was
changed for this footer, and no qualification was rerun. The required live
`GITHUB_TOKEN` gate remains CI's responsibility for the reviewed candidate;
these retained receipts do not bypass it or establish final release readiness.
