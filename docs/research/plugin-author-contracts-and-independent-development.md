---
id: research.plugin-authoring-contracts-2026-12-12
type: research
status: active
owner: architecture
summary: Source-backed choices, falsifying experiments, bounded authoring implementation and release-readiness evidence before plugin adoption.
---

# Plugin Author Contracts and Independent Development

<!-- cspell:words EEXIST SIGKILL -->

Automated AI-assisted research — advisory analysis for critical owner review.
Source observations and executed experiments retain their individual scope;
this research does not itself accept an ADR or qualify a product profile.

## Scope, authority and evidence date

Observation date: **2026-12-12**. The owner requested deeper investigation of
weakly specified plugin boundaries, immediate publication of a Draft PR,
parallel implementation, end-to-end qualification and repeated independent
review. Breaking changes are explicitly allowed before adoption. The existing
exclusion of real-product integration remains effective.

The [current delivery assignment](../architecture/plugin-delivery-plan.md#author-contract-and-independent-development-2026-12-12)
owns execution. This research explains choices and falsifying experiments;
it does not amend accepted ADRs, publish a stable product SPI or grant a new
production package. Implementation is in
[EF PR #93](https://github.com/agent-teams-ai/extension-foundation/pull/93).
The [previous design](../architecture/extension-operations-and-dependency-resolution.md)
and [OD-003](../open-decisions/OD-003-module-runtime-and-public-spi-choices.md)
remain the broader owner map. Historical qualification records retain their
original source, runtime and evidence scope.

### Exact baseline

| Component | Reviewed source or installed cohort | Meaning |
| --- | --- | --- |
| Extension Foundation | `fc814fd2e22fb083850db8c5206738c497acda87` | Starting main for this change; not the eventual candidate evidence source |
| Get Modular | main `f83823ad0f3ef2ed5cebbb1f5dfb34711d9651ed`; installed core/assembly `0.8.0`, Effect adapter `0.1.2` | Descriptor and composition owner; Effect `4.1.4` remains an outer implementation dependency |
| Live Module Updates | reviewed main `a9ec4a45584c2c491d29ae40a3f2a74ed057745d`; retained consumer archive `0.2.0`, SHA-256 `2f1120f039a40f92aff15c9d1857b9772b054a509f17802a93d4bce82ae94e05` | Reviewed main and actual installed archive are different coordinates; only the latter identifies this consumer's runtime dependency |
| Shared rules | Central `74e90272262a35db1504333e5b1f24092a4d0157` | Reuse and owner boundaries, not an extra plugin runtime |
| Development qualification | Node `26.12.1`, pnpm `11.20.0`, TypeScript `7.0.2`, Foundation `4.0.3` | Frozen install and tooling qualification passed before these experiments |

[LMU #69](https://github.com/agent-teams-ai/live-module-updates/pull/69)
is a parallel assignment for its own role-aware API, emitted-JavaScript
compatibility and bounded-history work. A reviewed moving head, helper or
plan is not a passed dependency upgrade. Preserve the retained EF archive;
a later adoption must explicitly change the cohort and repeat affected
qualification. Runtime/Custody Keeper work is not resumed by this PR.

## Findings that change the implementation

1. **A semantic implementation should not depend on the delivery framework.**
   Current examples mix owner semantics and copies of the contribution carrier.
   Replacing every copy with an EF type in the same public declaration file
   would leak EF into otherwise independent author projects. Split the files
   and profiles before adding helpers.
2. **A typed author can be correct without test instrumentation.** The existing
   fixtures increment `globalThis.efReviewWitness`. Requiring that global in
   the ordinary author oracle rejects valid implementations. Keep instrumentation
   where a particular fixture needs it; observe evaluation and effect dispatch
   at the existing Host-owned seams for the independent route.
3. **Separate source directories are insufficient evidence of independence.**
   An author who must clone EF and replace an internal fixture still depends on
   the repository layout and compiler. The deliverable must contain its own
   development tools and reuse a compiled version of the existing disposable
   Host, with no producer source available during the consumer run.
4. **Single-file artifact format need not mean single-file development.**
   A strict TypeScript check followed by the existing esbuild can close a local
   module graph into the already supported self-contained ESM artifact.
   There is no demonstrated need for another build system.
5. **One shared revision for unrelated boundaries would freeze accidental
   coupling.** Review's GM port and LMU command/result facade have different
   shapes even when old fixtures happen to use the same string and revision.
   Give each semantic surface one owner, then map them explicitly.
6. **A missing released baseline is not compatibility success.** Foundation's
   stock check returns `invalid-input` when the selected released API evidence
   does not exist. `errors: 0` does not override that outcome. Prepare the real
   release lifecycle instead of fabricating history or copying its checker.

These are concrete pre-adoption corrections. They do not require a new
container, universal plugin context, language-neutral IDL or transport layer.

## Alternatives and selection

### Contract packaging

| Alternative | Benefit | Failure or cost | Selection |
| --- | --- | --- | --- |
| One contract root containing semantic types, EF carrier and GM/Host descriptors | Few files initially | All authors acquire unrelated declarations; runtime/lifetime types can leak into public closure; revisions become coupled | Reject for the ordinary implementation profile |
| Pure semantic owner contract; separate EF declaration profile; optional narrow GM descriptor | Each dependency has an explicit purpose; existing owners remain canonical; contract-only implementation is independently compilable | A few explicit outer adapters and distinct revision names | Selected |
| New universal author SDK, transport schema and generated wrappers | Uniform entrypoint for many hypothetical runtimes | Introduces runtime, release and compatibility owners before a concrete second requirement; duplicates existing mechanisms | Defer; a real unsupported consumer must justify it |

The pure contract owns callable types, settings and semantic validators. The EF
profile uses the installed root `PointContribution`, `OwnerExtensionPoint` and
operation vocabulary. It must not maintain a second copy of the schema-2 wire
carrier. The narrow GM profile may use `defineContract` and the owner's types;
that permission does not admit Host handles, Effect scopes, FileHandle, React,
Electron, business repositories or a provider SDK into the semantic root.

### Independent author delivery

| Alternative | What it proves | What it leaves open | Selection |
| --- | --- | --- | --- |
| Add a source-path flag to the current repository campaign | The harness can read an external file | Still needs the EF checkout, private fixture imports and producer toolchain | Useful internal seam only |
| Generate a private owner-specific development kit from the existing campaign | Author can install frozen tools, check and pack source, run the installed Host and inspect exact receipts | Limited to the selected owner family, runtime and cooperative trust profile | Selected first route |
| Publish a generic author CLI or sixth production package | A convenient future distribution channel | Requires package identity, public export/bin admission, compatibility/support owner and independent release proof | Not selected by this assignment |

The selected kit is an output artifact, not a new production package. It contains
contract and cohort archives, compiled TEST Host code, a frozen development
lock and an ordinary editable starter project. The original project installs
only the semantic contract archive and must pass strict checking before capture;
working types only inside a tool-created temporary directory would leave the
author's editor and own build broken. Source assembly delegates existing author, verifier,
composition and LMU functions. The consumer uses the same packaged mechanism;
it does not receive a second Host implementation. Relative archive references
must resolve inside the relocated kit; loosening the ordinary package installer
for arbitrary relative paths would be an unrelated regression.

### Multi-file development

| Alternative | Practical consequence | Decision |
| --- | --- | --- |
| Require one source file forever | Simplest packaging; routine factoring becomes awkward before the first useful plugin grows | Reject as the primary author experience |
| Snapshot a bounded local TypeScript graph, check it, then bundle emitted JavaScript | Ordinary local helpers work; final artifact stays within the existing capture profile | Selected development profile |
| Run arbitrary project installs, build scripts and dependency plugins | Supports every build ecosystem but expands input, process and dependency ownership substantially | Outside this first route |

The initial developer profile admits at most 32 local TypeScript source files
and 512 KiB of source, with `index.ts` as entry. These are limits of this kit,
not the EF contribution model or a global maximum plugin size. The installed
semantic contract is a type-only author dependency. Local runtime imports are
closed by bundling; inputs outside the captured source, external runtime imports
and custom build/install scripts are not admitted. A later broader profile
must identify its concrete dependency need and qualification cost rather than
silently relaxing the existing one.

### Compatibility enforcement

Use the current exact-tuple matcher, strict installed declaration checks,
unchanged independently authored sources and semantic cases now. Preserve
real current archive bytes and support coordinates for the next cohort change.
This can detect a new candidate breaking an existing private implementation;
it does not manufacture an earlier public release.

For public API baseline enforcement, reuse Foundation's supported capability
and release-owned promotion route. Do not import its private extractor or
introduce another API-diff implementation. The real initial release needs
its package/version choice, change classification, reviewed baseline promotion
and protected evidence. See the release packet below.

## Primary-source comparison and applicability

The following are source observations, not executed competitor benchmarks.
They support a narrow design inference; they do not establish EF performance,
isolation, hot-update guarantees or universal compatibility.

| Primary source, read 2026-12-12 | Relevant observation | Applied inference and limit |
| --- | --- | --- |
| [VS Code extension testing](https://code.visualstudio.com/api/working-with-extensions/testing-extension) | Development test packages launch a real Extension Host, accept the extension's own directory and support a selected Host version | Give authors a runnable Host and explicit input path. Pin our cohort; do not copy a moving default or infer browser support from a desktop test |
| [Backstage frontend plugins](https://backstage.io/docs/frontend-system/building-plugins/index/) | A plugin's development entry can launch a minimal app with that plugin and explicit dependencies | A useful isolated development host is separate from product integration. Do not import its frontend framework or hot-reload semantics |
| [Backstage backend plugins and modules](https://backstage.io/docs/backend-system/building-plugins-and-modules/index/) | Typed extension-point references and plugin-owned implementations make customization explicit | Keep owner semantics separate from composition machinery. Its services, database and lifecycle policies are not our plugin contract |
| [esbuild TypeScript support](https://esbuild.github.io/content-types/#typescript) | Bundling removes types but does not check them or generate declaration files | Run the actual TypeScript compiler first; generate declarations with their existing owner. A successful bundle alone cannot qualify an author |
| [esbuild build metadata](https://esbuild.github.io/api/#metafile) | The build exposes input/output and import facts | Check the bounded emitted closure and remaining imports. A metafile is not proof that arbitrary JavaScript is isolated |

The old Backstage create-a-plugin page labels itself legacy and points to the
current frontend/backend guides above. The recommendation uses those current
guides, not the old page as evidence of the current framework contract.

## Exact contract obligations

### Independent identities

| Field or boundary | Owner and interpretation | Change action |
| --- | --- | --- |
| npm package version | Package release owner; distribution and install compatibility | Apply package SemVer and the actual package's pre-1.0 policy; never treat a version bump as payload conversion |
| EF carrier schema | EF; structural shape of inert contribution facts | Reader/writer migration qualified separately from owner payload changes |
| Extension point identity/revision | Capability owner; supported operations and binding semantics | Exact supported tuples; unsupported required point refuses |
| Payload contract identity/revision | Payload owner; validated data meaning, units and defaults | Exact selected relation; no automatic range negotiation or coercion |
| GM capability descriptor/revision | GM contract owner; provided callable/value shape | Keep the capability ID permanent; increase revision for every value-type change, including additive changes, and publish outside the preceding contract package's caret range |
| LMU invocation facade identity/revision | Facade owner; command/result shape and invocation lifetime | The selected Review facade differs from its GM port; qualify the explicit relation. An incompatible facade refuses before preparation |
| Configuration and persistent state schema | Actual owner of that data | Admit a transition only when the selected point owns such data; a stateless author has no mandatory state migration |
| Artifact digest and generation | Artifact verification and actual Host/LMU owners respectively | Digest selects immutable executable closure; generation selects admitted lifetime. Neither is a contract revision |

EF's safe-integer revision range, GM's positive 32-bit revision range and LMU's
string revision representation are not globally interchangeable. Restrict and
validate a particular mapping if it intentionally relates values. Do not narrow
all EF revisions or derive a facade identity from a different port merely to
simplify an example.

### Caller, provider and receiver roles

A published type is used in different directions. Review all affected roles:
the implementation accepts inputs and returns outputs; a caller sends inputs
and consumes outputs; a callback receiver may have both obligations.

| Proposed change | Compatibility question | Required response |
| --- | --- | --- |
| Required input field or narrower input union | Can an unchanged caller still invoke it? | Breaking for that role; explicit new revision/profile |
| New optional input | Is absence preserved, and does a present value create an obligation an old implementation cannot satisfy? | Optional syntax alone is insufficient; test unchanged providers with both absence and the new value |
| New output variant or error discriminant | Does an old exhaustive caller or receiver still handle every result? | Treat a closed union expansion as a breaking possibility, with role-specific evidence |
| Optional output field | Are old consumers unaffected and are new consumers valid when the field is absent? | Do not silently strengthen the semantic guarantee |
| Broader provider input or narrower output | Are structural and semantic promises both preserved? | Type assignability is useful evidence, not a substitute for behavior or GM's exact revision policy |
| Changed units/defaults/ordering/retry policy | Can identical source types now mean different behavior? | Semantic breaking change even if the declaration diff is empty |
| Internal implementation or diagnostics only | Do public results, error identity, authority and lifetime remain the same? | Keep ordinary implementation freedom; do not require a new schema for every refactor |

The existing [CMS contract rule](https://github.com/agent-teams-ai/get-modular/blob/f83823ad0f3ef2ed5cebbb1f5dfb34711d9651ed/docs/architecture/common-assembly.md#module-packages-and-contracts)
applies independently of these role questions: every GM value-type change,
including an additive one, increases its revision while preserving the capability
ID and the meaning of published revisions. The selected generation requires
the provider and each consumer to use the same revision. The accompanying
contract package version must fall outside the previous caret range: a new
minor for `0.x`, a new major from `1.0`. Passing source assignability or an
optional-input case does not waive that existing revision rule.

For this Review/Quota family, length is measured in **UTF-16 code units**.
The formatter is called once only when a finding exists. Receiver allow/deny
is observed once; exceptions retain identity and are not retried. Quota rules
have their own allowed/full/unknown cases. These small semantic obligations
must be maintained by the point owner, not inferred from TypeScript alone.

The selected profile permits bounded synchronous callbacks. They are not
serialized wire values or universal streaming ports. Persistent streams,
detached tasks, cancellation over transport and stateful upgrade each need a
concrete owner/profile; adding empty generic abstractions now would not prove
those behaviors.

### Inert preparation, authority and lifecycle

- Configure is inert preparation, not a fifth contribution operation. The
  existing vocabulary is Add/Observe/Decorate/Replace; each point declares its
  admitted subset. No universal ordering across unrelated points is inferred.
- Required unknown tuples refuse. Optional unsupported points may be omitted
  observably. Malformed known payloads and unsupported known operations do not
  become valid by setting `required: false`.
- Metadata validation and artifact capture do not execute the plugin. Evaluation
  and effect delivery have their own current-authority checks at actual seams.
- GM prepares composition. LMU owns the complete update operation. The Host owns
  canonical installation/state and actual authorization/effect primitives.
- A retained invocation may finish on A after B becomes current. Retention does
  not grant revoked authority; the actual receiver still decides current rights.
- Disable closes new admission according to the selected Host. Removal waits
  for the applicable retirement/disposition contract. Do not replace the real
  resource owner with a test counter or call cooperative scopes physical stop.
- Receipts/idempotency belong to actual state/effect owners when the profile
  needs them. Pure stateless functions do not implement an extra ledger.

## Experiments and falsifiers

These initial experiments reduce design uncertainty. The final installed
campaign remains the acceptance owner; a source spike is not signed/native
end-to-end evidence. Temporary dependency trees and mutable scratch archives
are not checked into the repository as released artifacts.

| Experiment | Method and result | Limit and maintained successor |
| --- | --- | --- |
| S1: ordinary semantic author | Remove TEST witness calls from an existing plain author; same 11 Review and 3 Quota cases pass. A type-correct code-point counter fails the UTF-16 case | Node `24.24.0` source execution only. The shared semantic oracle and external kit must repeat it against actual installed bytes |
| S2: declaration dependency closure | Node `26.12.1`, TypeScript `7.0.2`, strict options, `skipLibCheck: false`; pure emitted semantic declarations compile in an isolated package layout. A provider with narrower accepted input refuses. EF declarations consume emitted installed-layout core types. Injecting an EF export into the pure root without EF fails with TS2307 | No npm pack/install/publication proof from this experiment. Existing cold author and declaration profiles are the maintained archive acceptance |
| S3: normal local factoring | Actual packed/installed semantic contract plus `index.ts` and a local helper; strict TS `7.0.2` compile, esbuild `0.28.2`, two emitted local inputs, zero remaining runtime imports, all 14 semantic cases pass | Proves local helper feasibility, not arbitrary dependencies, signing or native lifecycle |
| S4: stock Foundation API check | Exact Foundation `4.0.3` with unchanged private core `0.0.0`; missing `architecture/public-api/core.json` gives exit 2, `invalid-input`, `PUBLIC_API_EVIDENCE_UNAVAILABLE` | `summary.errors: 0` is not PASS. No baseline was generated or promoted; use the real release-owned bootstrap later |
| S5: source-hidden consumer capability | Reviewer successfully launched exact Node inside a Linux mount namespace with the EF producer checkout hidden and independent source available | Establishes the test environment only. Run the complete generated kit there before claiming independence |
| S6: implemented source-to-archive path | Two independent reviewers exercised the actual builder. A valid local helper exposed TypeScript 7 platform-library resolution and esbuild's unsupported Unicode filter flag; both were corrected narrowly. The strict two-file build, exact packed executable/declaration bytes and 14 semantic cases then passed. External runtime imports and an invalid typed export refused; a top-level throw sentinel was packed without execution | Exact Node `26.12.1`, TypeScript `7.0.2`, pnpm `11.20.0`, esbuild `0.28.2`. This proves the implemented check/bundle/pack path, not yet the relocated signed kit or native lifecycle |
| S7: first complete kit | Local maintained producer/consumer passed in 97.5 seconds. An independent reviewer then repeated frozen cold install, native setup, original-project typecheck, signed invocation/replacement and a distinct fresh Host process with the EF checkout physically hidden. An unchanged independent two-file author passed; changing only its helper to count code points passed typechecking and failed semantic conformance | R1 kit SHA-256 `fcd0948c6811505cdfaf8fbc778a90e703f509b4783d644e842db9743a21357b`. This successful local packet precedes final report-identity, diagnostic and static-bootstrap corrections; it is not final-head or public release evidence |
| S8: reviewed R2 kit | Maintained producer/consumer passed in 94.7 seconds after the static installed Host bootstrap, six-file manifest binding and actionable refusals were fixed. Independent first use hid the entire producer workspace, installed into a cold store, checked the original two-file project, exercised the same signed bytes and restored in a distinct process. The type-correct wrong-unit helper refused with `semantic-case-failed` / `utf16-over-limit`, without a success receipt | Source snapshot `3ee97983b8f39f746ea0a5ad19c2c87d114cd883`; kit SHA-256 `701a9a1ac5d97126d31f3fb164d79da050d19fd42f16e54e0e78f36330cd2ac4`. Source and independent usage reviewers approved this technical lane. Hosted final-source checks and package admission are separate delivery gates |
| S9: hosted source and delivered kit | Push package campaign `49004110422`, attempt 1, passed on `8090397ac6a74ab8a673aae4f49913a99eb98d23`, including the new author-kit step, native executor and retained Node 24 consumers. The downloaded actual kit contains the corrected standalone guide. Comparing every regular-file byte with S8 found exactly one difference: `README.md`; all other 21 files are identical | Actual kit SHA-256 `c15adf836f1ea3fcef10fb35b42216b37f745fe2e69c1e3da069464989b7c4d5`; artifact `16629791425`. The genuine collector emitted all five source-bound proofs. Their adoption and the final PR/resulting-main gates remain separate from this source qualification |
| S10: actual initial API bootstrap | A new isolated typed-root toy on stock Foundation `4.0.3` / TypeScript `7.0.2` first refused ordinary checking without a baseline. At its actual initial `0.0.0` version with a genuine minor Changeset, `public-api-promote-release` created one native typed baseline; ordinary checking then passed without changing it. Patch-only classification and a missing baseline after versioning to `0.1.0` both refused without creating a baseline | Five actual CLI outcomes; no EF source/config/baseline change, fabricated released history or authenticated publication workflow. The supported v1 mechanism resolves the finite typed-root bootstrap choice; wildcard or asset bootstrap is not qualified by this experiment |
| S11: reversed native-call arrival | The aggregate work-capacity fixture released its first entered gate but awaited its first invoked call. Actual native reads can reorder those calls. A controlled reversed arrival through the actual `invocationBarriers` reproduced child exit 13 with the first call pending and second returned. Waiting for either original A call completed, preserved three other held calls and eventually returned all four originals | Actual Node `26.12.1` child outcomes: old wait exit 13, corrected wait exit 0. The initial observed CI failure was the retained Node `24.22.3` aggregate child in run `49006469317`, job `150735221627`; its redacted log does not identify the exact inner await. The corrected source subsequently passed both selected runtimes in run `49007981385`, attempt 1, package job `150740001961` |
| S12: exact post-fix R3 delivery | Maintained local producer and CLI consumer passed. Independent first use again hid the complete producer workspace, used an empty store and the unchanged two-file author, checked the original project and actual lifecycle/restart; the type-correct wrong-unit author refused. The downloaded hosted artifact's entire kit is byte-identical to that independent R3 | Source `e6de1d5727c1585e09694c6bdeefc90722acd4e6`; kit SHA-256 `816d20656f63550eef5622493e2e1086c386c4351fa9988f8c207b3ef34f83cb`; artifact `16630589485`. Each original project saw 69 native TS library files, one installed semantic declaration and its two own files. The first external attempt exhausted scratch space; it remains a failed environment attempt, not PASS. The unchanged campaign passed after removing only reproducible old reviewer caches |

S2 used `strict`, `exactOptionalPropertyTypes`, `noUncheckedIndexedAccess`,
`noEmitOnError` and `skipLibCheck: false`. Its reviewed semantic source SHA-256
was `e85e2477ee8507d0d93bcdffe23367542a686b091c078f6f47f40e336c71da5d`;
separate declaration profile was
`27b08cec8dcee6d761ddd801170eb9c3bb55444860b8c5d85cf9c1868d094513`.
S3's installed contract archive was
`59f8d615c1ef7e14aa2faa1998b1354cc34a490da89af3dc18ee3628a43b6dc9`
and executable bundle was
`1a326743d5f2fa33b8386dd250ce42a11052c2c303d8c33d78e3060dc03d2917`.
These identify experiments, not the final candidate. The maintained command
and final campaign receipts below must identify their own source and bytes.

S6's reviewed builder source SHA-256 was
`f4e784e6ab69e622c58112bc0099977fc9e75d3ba50f238321155018cc2cfb16`.
The separate reviewer's unchanged valid two-file provider produced executable
`78d273577987587ea07b69871071d0872fccbab64a98be42a0613a604d2a4ba3`;
changing only its helper to count code points produced
`4db3473cef4da29797c48a96843f38e99e9b77773c5819eb0a6725b9c717e07b`
and the `utf16-over-limit` case refused it. These local results do not claim
publication or replace the final source-bound campaign.

S8's installed independent author archive was
`d7ebc58d0bbe0a77b13630c4d60095b717da305955aa8fd36cac3e104e2f74ea`.
Its executable matched S6 unchanged; the original project's compiler closure
contained 69 selected native TypeScript standard declarations, one installed
semantic declaration and two author files, with no unexpected input. Host PID
371 and restart PID 720 observed the same checkpoint and receipt bytes;
disabled restart made no preparation, evaluation or effect calls. The success
receipt's `kitManifest` matched actual `kit.json` SHA-256
`7e71bd71f12068c218822b47c4f96cbf6a083cf5210bc67432a1f4e0a2c9c08a`.
The final documentation correction replaces two checkout-relative links in
the embedded guide and names the LMU archive through `kit.json`; it changes
the guide bytes, not the reviewed runtime. Hosted qualification must still
produce and test its own exact successor archive.

S10 used newly written package `@ef-qualification/bootstrap-review-point`;
its source SHA-256 was
`527b78f3c8e4843cf0c58534f2d595fa3ec5bbb32feeb972338695d4caeb3fd6`
and created initial baseline SHA-256 was
`31ded5cc3abc4d4d83b63b4e5070d675ded9eaeba5e3b63e238d6b6ecd51b81e`.
The normal pre-promotion check returned `PUBLIC_API_EVIDENCE_UNAVAILABLE`;
the two negative promotion controls returned
`PUBLIC_API_BASELINE_BOOTSTRAP_CHANGESET_INSUFFICIENT` and
`PUBLIC_API_BASELINE_BOOTSTRAP_NOT_INITIAL`. All refused with exit 2.
The genuine initial promotion and subsequent normal check both exited 0.

## Implementation sequence and reviewable acceptance

| Stage | Concrete work | Exit and falsifier |
| --- | --- | --- |
| A1: semantic boundary | Move EF carrier typing out of the pure Review/Quota root; consume canonical core types; give GM descriptor and LMU facade their own owners | Strict semantic-only author install; installed declaration profile; wrong tuple/descriptor/facade refusal; no production export growth |
| A2: ordinary oracle | Share owner semantic cases between existing authors and external input; remove ordinary-author dependence on TEST globals | Plain independent implementation passes; wrong-unit mutant fails; actual Host observations remain effective |
| A3: source and build | Capture admitted local files, typecheck against installed declarations, bundle emitted files and pack exact output | Local helper passes; escaped/external runtime inputs refuse; compiler diagnostics remain usable; no user script execution |
| A4: kit producer | Package contract/cohort/compiled existing Host, exact tools/lock, editable starter project and entry commands | Relocation preserves archive bindings; the original author's project resolves installed semantic types and passes strict checking; its closure has no Host/tooling dependencies; no checkout path is embedded as a required dependency |
| A5: external journey | Unpack kit, install frozen tools and check/pack author source with producer source hidden | Signed capture and useful invocation, incompatible B refusal, retained A across accepted B, selected disable/remove/restart/cleanup evidence; report identifies exact inputs |
| A6: automation | Wire the existing qualification campaign and artifact retention; update governed source inputs and applicable authentic admissions | Current-source jobs pass; no required check or inventory exclusion is weakened; unrelated profiles retain their real applicability |
| A7: documentation | Update author route, operations profiles, OD-003, current plan and this research; prepare release packet | A new author follows commands without internal-file substitution; existing historical receipts remain distinguishable |
| A8: final review | Independent boundary review, independent source-hidden usage and implementation/evidence review | Fix material findings, rerun affected cases, finish required final-head checks; queued/skipped or previous-source results do not count |

The root integration owner controls root manifests, workflow/source profiles,
documentation, evidence delivery and commits. Contract and authoring lanes
modify disjoint implementation paths. A read-only reviewer supplies an
independent author and a wrong implementation rather than importing the
producer fixture as the second author. Reviewers are not auto-assigned on GitHub.

### Scope and cost discipline

The selected changes introduce no new EF/GM/LMU core mechanism. The initial
allowance is 200–500 development/helper lines, 500–1,000 qualification lines
and 350–650 documentation lines, including moves and reuse. Local multi-file
support adds an estimated 70–110 development lines and three or four focused
controls within that work. These are estimates, not a schedule or measured
remaining LOC. Initial estimate confidence is 5/10, expected reliability 9/10
and complexity 5/10; revise from the actual diff rather than silently widening
the kit. Do not sum this allowance with already completed R1–R6 or LMU #69.

Measured against the starting main at implementation snapshot `3ee97983`:
35 qualification/fixture files added 1,149 lines and removed 209; four integration
files added 29 and removed one; six documentation files added 599 and removed
92. No production package source changed. These counts include extracted and
moved helpers, the independent kit and maintained negative controls; they are
not a claim that all changed lines implement new runtime behavior. The measured
scope fits the combined development and qualification allowance above.

No database, catalog service, general project generator, custom bundler,
universal plugin SDK, renderer, generic transport or public release is needed
to prove this route. A test-only Linux mount namespace verifies source
independence; it is not a new runtime dependency or JavaScript sandbox claim.

## First stable product-SPI release packet

The author kit closes a development gap. The selected stable product-point/SPI
route has the following ordered release exits. The packet can be prepared now;
its gates must retain truthful status. This does not require C6b product
integration for every ordinary EF library publication: each library retains
its own applicable package/publication successor and release owner. This
research does not decide a new blanket publication prerequisite for those
libraries.

### Concrete pre-adoption identity and compatibility decisions

P2/P3 must not leave already chosen package identities or compatibility rules
as unspecified future work. The first table records existing admitted facts;
the following release choices are the recommended policy selected for the next
applicable owner packet. They do not amend accepted ADRs, change the current
private `0.0.0` manifests, assert registry ownership or perform a publication.

#### Existing EF ordinary-library boundaries

| Admitted package | Supported entrypoints in the current packet | Existing runtime dependency boundary |
| --- | --- | --- |
| `@extension-foundation/core` | `.`: compiled ESM and declarations | None; owner-defined contribution facts remain portable |
| `@extension-foundation/node-artifact` | `.`: compiled ESM and declarations | Existing module lexer; artifact capture and loading stay in this Node adapter |
| `@extension-foundation/catalog` | `.`: compiled ESM and declarations | None; catalog facts remain portable |
| `@extension-foundation/node-catalog` | `.`: compiled ESM and declarations | The portable catalog and official `tuf-js` |
| `@extension-foundation/artifact-planner` | `.`, plus exactly `./solver.wasm` | Existing SemVer dependency and owned WASM asset/build closure |

[ADR-0016](../decisions/0016-provisional-contribution-and-verified-artifact-packages.md),
[ADR-0017](../decisions/0017-private-catalog-and-artifact-planner-packages.md)
and the actual manifests already select these names and boundaries. Curated
root symbols are the baseline candidate; `src/*`, `dist/*`, fixture/Host paths,
the development CLI and a CommonJS `require` entry are not supported imports.
There is no need for a sixth universal contracts or author SDK package.

Before publication, inspect the actual archive for resolved registry dependency
coordinates, legal notices and permitted exports. A source manifest's
`workspace:` or `catalog:` placeholder is not a publishable dependency proof.
Foundation's existing baseline mechanism owns the exported-symbol comparison;
this packet adds no second extractor. The semantic author contract stays free
of EF, GM, LMU and Host implementation dependencies. Separate EF declaration
and GM descriptor profiles retain their explicit purpose and dependencies.

#### Selected recommendation for the first public release policy

| Decision | Concrete recommended policy | Required evidence or limit |
| --- | --- | --- |
| Initial ordinary-library version | Start each selected library at `0.1.0`; support its named `0.1.x` family | No automatic release of all five packages, shared umbrella version or stable `1.0` claim from private qualification |
| Patch changes | Preserve source and behavioral contracts throughout the supported minor family | An implementation fix must preserve published revision meaning, units, defaults, ordering, error identity and lifetime promises |
| New or changed public surface | Use at least a new minor in `0.x`; a breaking change after `1.0` requires a major | GM additionally requires a new revision and a package version outside the preceding caret range for every value-type change, including additive changes |
| Support window | Begin with one explicitly named minor family and its exact qualified cohorts | No implicit N-1, cross-revision negotiation, calendar LTS or promise of every runtime patch; expanding support is an explicit qualification decision |
| Retirement and migration | Publish deprecation/migration instructions before removal in a permitted breaking release; preserve the unchanged caller/provider witnesses | Projects retain their selected immutable cohort until an explicit upgrade; changing a version does not convert payload or state |
| Cohort qualification | Record package versions/digests, point/payload revisions, GM descriptor, LMU facade, runtime/target and compiler where applicable as distinct fields | A SemVer support line does not authorize a different GM revision or an untested Host/LMU combination |
| Configuration and state | Declare owner, schema/revision and transition only for data the actual point owns; use explicit `none` for a stateless provider | Durable Host receipts, grants and native resource ownership are not implicitly plugin state |
| Per-point policy | Name the supported operations and exact tuples, cardinality/order/conflict behavior, failure outcomes, units and callback/cancellation obligations | Unspecified operation or conversion is not a default. Reuse the role/change matrix above for both unchanged callers and providers |

The current private evidence has precise scope: the author kit uses Linux x64,
Node `26.12.1`, pnpm `11.20.0`, TypeScript `7.0.2` and esbuild `0.28.2`;
the native artifact campaign also checks the same retained archives on Node
`24.22.3`. Browser qualification belongs to the planner's selected Chromium
profile. These observations do not imply a full-stack browser profile, every
Node 24/26 patch or every TypeScript 7 release. The future published support
table must name and qualify its own selected cohort.

Keep the independent metadata planes exact: contribution carrier schema 2,
point revision, payload revision and catalog schema 2 are different contracts.
The planner's current closed `readReleaseManifest` shape does not have a
`schemaVersion` field; its interpreter belongs to policy
`extension.artifact-planning/v1`. Do not invent a common schema number or silently
extend that decoder. A changed shape needs the owning decoder/policy successor
and its migration evidence. Required unsupported tuples refuse; explicit
optional omissions remain observable; malformed known payloads or unsupported
known operations do not become valid through `required: false`.

#### First product semantic contract candidate

The existing selected product point has concrete semantics. Its owner is
Orchestrator / Agent Context. Accepted
[ADR-0121](https://github.com/agent-teams-ai/agent-teams-orchestrator/blob/2526abd0080782a2ff9627cfbf0624ee7396af76/docs/decisions/0121-first-server-manifest-summary-profile.md)
and the [current owner port](https://github.com/agent-teams-ai/agent-teams-orchestrator/blob/2bbe160938b59530513cd345744c0741cd14476d/packages/contexts/agent-context/src/features/sandbox-manifest/application/ports/manifest-summary.ts)
provide this candidate for the next owner packet:

| Field | Existing candidate to preserve |
| --- | --- |
| Semantic exports | `ManifestSummaryInput`, `ManifestSummaryRequest`, `ManifestSummaryFormatter`, `manifestSummaryLimits` |
| Reduced input | Read-only `name`, `workspace`, `agentProfileVersion`, `runPolicySnapshot`, optional `roleKey`, `createdAt`; preserve supplied values |
| Callable port | Read-only function property `summarize(input, request): Promise<string>`; request contains only the original `AbortSignal` |
| Size and output | 4,096 UTF-8 bytes for the reduced input and 2,048 for literal plain-text output; no truncation, repair or interpretation as active content |
| Lifetime | Cooperative original cancellation; no implied process termination, automatic retry, wire serialization or authority grant |
| Package identity preparation | Keep leaf `manifest-summary-contract`; its owner must confirm the actual controlled npm scope before external authors receive permanent imports |

Orchestrator #174's current `@orchestrator-c6b/manifest-summary-contract` is a
private `0.0.0` qualification identity, not an approved public coordinate. The
`manifest/summary` example in EF's guide is also not the actual product point
identity. The owner must select that permanent point ID and its exact
operation/payload and GM/LMU relation; EF must not infer them from a package
name or give the product contract a universal EF owner. The asynchronous
Manifest Summary port and synchronous Review/Quota callbacks are distinct
profiles, including their UTF-8 byte and UTF-16 code-unit semantics.

These identity decisions can be prepared before product integration. Actual
current `context.read`, authenticated Target, action-bound human confirmation,
publisher/registry rights, protected receipts and fencing/recovery remain
their owners' execution evidence. Numerical confirmation freshness or clock
allowances are not invented here. The admitted real product slice and its two
independent implementations remain necessary for stable product-point promotion.

### Ordered release exits

For the first finite typed contract root, select the existing Foundation v1
initial-release route verified by S10. Prepare the genuine initial minor-or-major
Changeset and extraction inputs while the actual package is still `0.0.0`.
The reviewed release-owned workflow performs initial promotion before consuming
that Changeset and advancing the version, then follows the normal version/release
promotion flow. Starting at `0.1.0` with an absent baseline is too late for this
bootstrap. Required PR CI must protect release-owned baseline mutation; normal
feature checks remain read-only. The installed Foundation `4.0.3` README
reserves `public-api-promote-release` for the Changesets version workflow.
Do not copy the toy baseline or infer a qualified publication pipeline from
this local mechanism test. Other export/asset profiles retain their actual
supported route; v2 requires its separate trusted-history/authority qualification.

| Exit | Concrete packet | Owner and stop condition |
| --- | --- | --- |
| P1: actual semantic point | Existing selected C6b manifest-summary point, its accepted six-field semantics and two independently authored implementations of that point | Actual point owner. Review/Quota fixtures cannot substitute; keep real-product integration outside this PR |
| P2: release identity | Apply the concrete ordinary-library names/exports and proposed `0.1.0` policy above; bind actual published dependency closure/cohort and the product owner's controlled namespace/point identity | Package/architecture owner. Existing five EF packages remain private `0.0.0`; do not turn the kit into a sixth production package or publish a fixture namespace |
| P3: compatibility support | Apply the selected single-family recommendation, role/change matrix, exact revision rules, per-point error/config/state obligations and migration-before-removal policy | Semantic and package owners. Admit the actual published support table; do not infer another runtime, N-1 support or a calendar promise from private checks |
| P4: actual API baseline | Execute the S10-supported v1 initial typed-root bootstrap in the protected release-owned flow, with a genuine minor-or-higher Changeset before leaving `0.0.0`, then normal version/promotion | Release owner. Actual baseline and mutation authority still need evidence; other profiles and v2 retain their separate qualified route |
| P5: immutable publication | Build once, qualify exact archive bytes, use the existing approved publication identity/provenance route and retain digest | Publisher. A rebuilt tarball or successful dry-run is not publication of the qualified bytes |
| P6: registry consumer | Download the actual registry artifact into a clean consumer, verify bytes/exports/peers and run unchanged provider/caller plus selected Host cases | Consumer qualification owner. Source imports, workspace links and a local pack do not establish registry usability |
| P7: discoverability | Release-linked install/check/pack/run/update instructions, support limits, migration example and concrete troubleshooting | Author documentation owner. An independent agent walkthrough is useful evidence, not a measured human usability study |

The accepted public-point and custody floor in ADR-0008/0011 remains applicable.
User permission to improve or break pre-adoption code does not itself make a
fixture into a real product extension point. The first actual product slice
must be separately admitted when that scope is opened. GM's stable 1.0 product
adoption gate is also its owner's exit, not an implied consequence of this kit.

## Review and execution ledger

| Round | Review focus | Result and next evidence |
| --- | --- | --- |
| R0: existing state and alternatives | Canonical carrier, pure closure, source-path independence, distinct identities and release evidence | Selected split contract plus generated private kit; rejected dependency leak and another generic SDK |
| R1: falsifying experiments | Plain author, strict declaration closure, local helper bundling and missing baseline | S1–S4 discriminate the alternatives; remaining installed/lifecycle acceptance is explicit |
| R2: implementation and external use | Actual changed source, owner joins, source-hidden independent author and semantic mutant | Independent review fixed the missing EF/artifact-to-GM support relation, narrowed documentation to the actual Review profile and distinguished GM graph preparation from LMU pre-preparation refusal. It separated the stable product-SPI packet from ordinary library publication. Original-project type resolution and a real fresh-process restart were added to the external acceptance. These changes passed the complete S8 external campaign |
| R3: final technical review | Exact runtime/toolchain, static installed Host root, source closure, report provenance, actionable failures and independent first use | S8 passed; two independent technical reviews approved with zero remaining material findings in their scopes. Actual missing-source/index, external runtime import and modified-launcher controls refuse. Embedded guide navigation was corrected without changing runtime semantics |
| R4: final delivery | Governed inputs, exact bytes, required checks, unresolved review findings and resulting delivery state | S9's genuine source campaign passed; collector job `150730571977` binds package job `150727515257`, proof steps 23–27, on run `49004110422` / attempt 1. Source inventory has 357 files and SHA-256 `5763b39075f893200abc075802a3b80032f73f0ad7c1bc37f7ae6c05b20caa6b`. Six admission/policy metadata records adopt those exact proofs. Authenticated package-admission job `150734158379` passed on metadata candidate `d89369121a15892ca8a0644d8fe1ea65ce7b35a5`; the final protected-merge and resulting-main record belongs to PR #93 |
| R5: pre-adoption decision completeness | Separate decided package identities from proposed release/support policy and unavailable actual product evidence | Two additional read-only reviews requested concrete P2/P3 values and approved the resulting card. S10 resolved the stock typed-root bootstrap mechanism and its ordering through actual positive/negative CLI outcomes. The packet preserves the concrete owner product port without claiming its fixture namespace is public |
| R6: final-head concurrent qualification | Investigate the actual aggregate child failure rather than repeat the same run until green | Two reviewers independently identified and approved the S11 correction. Four pending calls, fifth-call refusal, restoration of exactly one slot and eventual checking of every original promise remain the oracle. S12 and the hosted source campaign passed. Collector `150742584716` binds run `49007981385` / attempt 1 / package job `150740001961`, proof steps 23–27, to source `e6de1d5727c1585e09694c6bdeefc90722acd4e6`. The 357-file source digest is `6d637bb739309770969c97ada2525495064d09ee3e8f16e91f0377057a535144`; the six current admission/policy files adopt those actual proofs. PR #93 records their final authenticated admission and delivery |

At the starting audit, the overall architectural direction was assessed at
**9/10** and plan detail at **8/10**; the first public-release packet was **7/10**
because it mixed fixture readiness, author independence and future publication.
These are engineering judgments, not test statistics. The choices and exit
conditions above make the work reviewable. After S8–S10 and the additional
contract/release reviews, the plan's correctness and selected-increment detail
are each assessed at **9/10**. This includes concrete P2/P3 recommendations and
a supported P4 mechanism, not completion of public release gates. The independent
author route and exact superseding hosted source have passed;
[PR #93](https://github.com/agent-teams-ai/extension-foundation/pull/93) records
the final reviewed head, authenticated admission, applicable checks, merge and
resulting-main verification.
Public product-SPI readiness remains a different judgment, bounded by P1 and
the actual P2–P7 owner/release evidence. No text-only planning improvement turns
those remaining gates into successful execution.

## Integration evolution follow-through, 2026-12-12

The owner requested a further review of decisions that become expensive after
many plugins and projects depend on them, with breaking changes permitted now.
The [current integration increment](../architecture/plugin-delivery-plan.md#integration-contract-hardening-2026-12-12)
owns its implementation and delivery. The completed PR #93 evidence above is
the starting baseline, not a claim that all future plugin profiles are qualified.

### Scope and exact sources

| Source | Observed identity and role |
| --- | --- |
| EF | `37f2405b15c5eeae7a8d27f8868eceb7bc0765e0`; delivered independent author route and current TEST Host |
| GM | `f83823ad0f3ef2ed5cebbb1f5dfb34711d9651ed`; existing neutral composition and exact descriptor rules |
| LMU | `b4441cd67d880b88e7acb9ca39287413305c9978`; current private 0.3 delivery and authoring/ownership guidance, not an implicit replacement of EF's retained 0.2 archive |
| Central | `74e90272262a35db1504333e5b1f24092a4d0157`; current owner directions and first-contract acceptance route |

The relevant pre-adoption questions are callable semantics, admitted value
ownership, exact artifact/configuration binding, activation/resource identity,
dependency roles, lifecycle and placement. Keep the existing pure semantic
package, explicit EF/GM/LMU mapping and separate Host authority. Do not add a
universal context, event bus, SDK, migration engine or transparent RPC merely
because a later profile might need one.

### Confirmed gaps and discriminating observations

Four focused experiments reproduced the hypotheses. The receiver experiment
used the current strict TypeScript 7.0.2 compiler and the existing 14-case
oracle. The installed input/resource experiments used the actual PR #93 R3 kit,
SHA-256 `816d20656f63550eef5622493e2e1086c386c4351fa9988f8c207b3ef34f83cb`,
its retained LMU 0.2 archive, actual GM/Effect composition and native FileHandles.
They reused already admitted inputs; these experiments do not constitute new
signature, package or registry qualification. The retained-metadata experiment
invoked the installed Host's inert reader and admission on bounded synthetic
asset bytes and a shallow-frozen capture-shaped record. It did not exercise
verification or the signed capture pipeline; that join belongs to the maintained
signed campaign.

| Gap | Old observed behavior | Selected owner and correction | Maintained falsifier |
| --- | --- | --- | --- |
| F1: implicit receiver | An explicitly receiver-dependent author strictly compiled and passed all 14 semantic cases, but namespace calls and the standalone Host's extracted call produced different findings; the latter prefixed the finding with `undefined` | Semantic owner selects functions requiring no caller-supplied receiver. All three functions and both callback positions declare `this: void`; existing Host/oracle call sites invoke extracted functions normally | Explicit receiver requirements fail in all five typed positions; an inferred receiver-sensitive method and callbacks invoked with a substituted receiver fail the runtime oracle. Plain functions, closures and deliberately bound methods remain positive |
| F2: admitted input alias | While an invocation was held, changing the original title from length 90 to 3 changed its eventual result; changing `publish: false` to `true` reached the already granted receiver | The existing Review application facade synchronously copies its two scalar input fields at ModuleEntry, before entering Effect or suspending. It freezes only that private copy | Immediate mutation after `invoke` returns and mutation at the actual held invocation both preserve the admitted title and read-only request. Current receiver authorization remains independently enforced |
| F3: captured settings alias | In the controlled capture-shaped record, changing a nested parsed contribution from limit 80 to 1 changed repeated admission while its digest and closure fields stayed the same | The existing capture boundary retains encoded contributions as an immutable string; each existing admission produces its own settings snapshot | The initial candidate has no overriding Host settings. Mutating an independently parsed caller copy preserves its signed default 80; explicit replacement configuration still selects a separate closure and limit 5 |
| F4: incomplete physical key | Two distinct domains with the same local generation ID and physical parent caused the second real exclusive open to fail with `EEXIST`. Distinct private parents hid the collision | The actual preparation context supplies the domain. The existing native owner uses a bounded hash of `JSON.stringify([domainId, generationId])` for its file name | Same generation, same parent, distinct domains: both real files open with independent useful settings. Closing one domain preserves useful work in the other; actual FD close, shared capacity, open-failure cleanup and borrowed sibling checks remain |

F2 and F3 are private Host ownership defects; they are not evidence that artifact
signature verification was bypassed. F4 concerns domain-local identity within
this cooperative TEST owner. A scoped file name is not a sandbox, a new epoch
protocol or proof of arbitrary same-domain generation reuse after a crash.

### Alternatives, counterevidence and scope cost

The alternatives below are concrete choices at the existing seams. They do not
require another public package or core runtime. Estimated changed production
lines **P=0**; the contracts, adapters and checks are all in the existing TEST
profile. T includes those executable qualification fixtures. Documentation and
final source-bound admission refresh are accounted for separately. U is
confidence in direction, N expected reliability within this profile, and C
complexity; these are judgments, not measured probabilities.

| Decision | Credible alternatives and strongest counterargument | Selection and incremental estimate |
| --- | --- | --- |
| Callable receiver | Consistently supply the module namespace, or require no supplied receiver. Fastify demonstrates a legitimate framework-owned binding contract; `this` is not intrinsically wrong | Select receiver-free calls for a portable pure semantic package. Bound methods intentionally retain their own receiver. P=0, T=80–150 lines, 0.5–1 engineer-day; U=9, N=9, C=3 |
| Invocation ownership | Borrow until settlement; flatten the facade into primitive arguments; or capture the existing flat DTO. Borrowing avoids a copy but silently constrains callers throughout a potentially long retained invocation | Select synchronous capture at the already present ModuleEntry. No generic cloning, proxy handling or recursive object support. P=0, T=40–75 lines, 0.25–0.5 day; U=9, N=9, C=2 |
| Captured metadata | Recursively freeze parsed owner data; parse the immutable captured asset on each use; or retain its already validated encoded contributions | Select the immutable string. It removes the mutable alias without another recursive freeze implementation or repeated verifier access. P=0, T=25–50 lines, 0.25–0.5 day; U=9, N=9, C=2 |
| Native resource identity | Give each domain a private directory, or include the actual domain in the physical key. Globally unique generation IDs would hide the missing scope and change unrelated callers | Select the unambiguous pair under the existing shared parent and capacity owner. Private per-domain directories remain legitimate for a different owner. P=0, T=40–70 lines, 0.25–0.5 day; U=9, N=9, C=2 |

Two alternatives are sufficient where they express the real tradeoff; there is
no invented third framework. The aggregate estimate remains 1–3 focused
engineer-days including integration/review, with estimate confidence 7/10 after
the experiments. Actual diff and execution evidence supersede these ranges.

### Independent revision changes and migration

The exact current profile is intentionally breaking. Existing immutable kits
and their evidence keep their historical meaning; they are not relabeled.

| Boundary | Current selection | Why it changes or stays |
| --- | --- | --- |
| EF carrier | Schema 2, unchanged | Structural contribution encoding is unchanged |
| Review point and settings payload | `document/review@1`, `document/review-rule@1`, unchanged | Add semantics and `{ limit }` meaning are unchanged |
| Quota point and settings payload | `scheduler/admission@1`, `scheduler/quota@5`, unchanged | Queues/capacity data has no changed meaning |
| Executable artifact ABI | `document/review-rule@2`, loader `document-review-v2` | ABI1 admitted receiver-sensitive implementations. A GM-only revision change would silently reinterpret those old executable bytes |
| GM Review capability | Same `document/review-rule` ID, revision 2 | The callable contract changes. Keep exact descriptor agreement and the existing CMS version policy |
| LMU Review facade | `fixture/review-invocation@2` | Its separately owned promise now fixes the flat command at ModuleEntry; the coincident number does not derive from the GM or artifact revision |
| Development kit format | `review-authoring-kit-v1`, unchanged | The archive/manifest format is unchanged; exact source, archive and manifest digests bind the new contents |
| Private qualification package versions | `0.0.0`, unchanged | These are content-bound private TEST archives, not an unchanged public release. A real published successor follows its release and caret-range policy |

Migration for a current example author is explicit: remove dependence on the
caller supplying `this`, use a closure or bind a method when exporting it, and
obtain the new exact contract/kit cohort. A Host selects the ABI2-to-GM2 mapping
explicitly and the facade2 promise independently. It cannot infer either from
the npm package version or the Review settings payload revision.

The genuine signed predecessor control must first capture ABI1 successfully
with its own matching identity. The ABI2 loader then refuses it with
`artifact.binding` before calling authorization, evaluating code or delivering
an effect. A bad signature or an intentionally wrong expected identity is a
different refusal and cannot substitute for this control. Old/future GM
descriptors and the old LMU facade also refuse at their respective real seams.

### Refreshed industry evidence and applicability

The earlier [OpenClaw audit](openclaw-plugin-and-reload-audit.md),
[ecosystem comparison](plugin-ecosystem-scale-and-composition.md) and
[reuse warnings](reuse-first-live-plugin-updates-2026-11-22.md#reuse-warnings-to-carry-into-the-review)
already cover static manifests, authority ownership, explicit lifecycle and
generation overlap. This refresh inspected primary sources on 2026-12-12; it
did not install or execute these upstream applications. Exact inspected refs:
OpenClaw `c166996c5bfecd214af6b7114aaa3c2ad53c3b9f` (source package version
2026.12.10); VS Code release 1.150.0 `c1c08d4bc39acf595a956a93846b9cd257d466af`
and docs `4a7b499a600f8cce47dc8703749005c84cf3d8f6`; Fastify 5.12.9
`8c17506850d66cd2cd6180460921635be4ddf7e3` and fastify-plugin 6.0.1
`881fb922ef8e39b0bc0578ba31fc0ff4d7a8a2d3`. These coordinates identify source
observations, not a qualified combined dependency cohort.

| Primary source | Observation and counterevidence | Consequence here |
| --- | --- | --- |
| [OpenClaw SDK status](https://github.com/openclaw/openclaw/blob/c166996c5bfecd214af6b7114aaa3c2ad53c3b9f/docs/plugins/sdk-overview.md#L25-L38) | Its plugin APIs remain experimental and authors are asked to pin/test the Host. A large ecosystem does not establish a stable author contract | Keep our exact private support claim; publish a wider compatibility promise only with unchanged authors/callers on every declared supported cohort |
| [OpenClaw version fields](https://github.com/openclaw/openclaw/blob/c166996c5bfecd214af6b7114aaa3c2ad53c3b9f/docs/plugins/manifest/package-json.md#L47-L67) | Install-time Host/API compatibility fields have different roles from package versions and peers | Preserve independent identities and an explicit installed binding; a peer range is not proof that the selected runtime implements the semantic contract |
| [OpenClaw compatibility](https://github.com/openclaw/openclaw/blob/c166996c5bfecd214af6b7114aaa3c2ad53c3b9f/docs/plugins/compatibility.md#L20-L123) | Runtime API deprecation and durable configuration/state migration are separate work, with explicit supported migration behavior | Retiring an API does not authorize removing a supported data reader. Any future stateful point must qualify old data, writer ownership and migration before changing its durable promise |
| [VS Code remote extension APIs](https://github.com/microsoft/vscode-docs/blob/4a7b499a600f8cce47dc8703749005c84cf3d8f6/api/advanced-topics/remote-extensions.md#L144-L156) | Direct exported APIs do not span separate local/remote Extension Hosts; command communication requires its own transport-compatible interface | The current synchronous callbacks are local ports. A process/Worker/network boundary needs an explicit asynchronous wire contract and authority/lifetime join, not a transparent proxy over this API |
| [Fastify types and binding](https://github.com/fastify/fastify/blob/8c17506850d66cd2cd6180460921635be4ddf7e3/docs/Reference/TypeScript.md#L645-L660) | Declaration merging can make types available without a loaded runtime plugin; the same guide explicitly types bound decorator methods | Retain actual runtime descriptor/binding checks. Receiver-free is a deliberate choice for this pure port, not a claim that every framework must ban bound methods |

These comparisons reinforce the selected narrow fixes and existing owner
boundaries. They do not justify adding a universal service bag, automatic
dependency installation, event bus, RPC layer or another update coordinator.

### Contract facts to settle before multiplying integrations

Use the existing [caller/provider matrix](#caller-provider-and-receiver-roles),
[first product contract card](#first-product-semantic-contract-candidate) and
[release exits](#ordered-release-exits). This is a compact reading order for an
actual new semantic port, not a new registration form for every internal helper.

| Fact the integration must name | Current answer or owner | When additional implementation is justified |
| --- | --- | --- |
| Meaning and owner | Pure semantic package owns units, defaults, error/variant meaning, callbacks and callable receiver. EF payload, GM capability and LMU facade have separate identities | A concrete capability needs behavior that the current port cannot express; preserve its own version and unchanged caller/provider evidence |
| Input/output/configuration ownership | Review captures scalar commands at ModuleEntry, admits immutable effective configuration, returns detached string/boolean data and permits no retained borrowed callback | A real nested DTO, mutable result, persistent cursor or borrowed resource needs a declared lifetime/owner and discriminating consumer case, not a blanket deep-clone promise |
| Dependencies and authority | Required/optional declarations select exact admitted dependencies; capability availability does not grant access to a user/resource. Host/receiver owns current permission and effects | The actual Host needs durable installation/grants or additional effect authority; integrate their existing owners instead of adding those stores to EF or LMU |
| Update and configuration activation | Existing GM preparation and LMU retained-generation operation. Prior evidence changed configuration together with implementation; this increment also selects a same-artifact/different-configuration transition inside the existing 16-step history and restart campaign | A stateful/streaming/detached-task profile must select the existing LMU lifetime/custody guarantees and supply the missing actual owner proof |
| Placement and isolation | Current private profile is local cooperative JavaScript. Callback arguments are not wire values; native owner cleanup is not hostile-code termination | A real cross-process, browser Worker or UI integration needs its selected wire/renderer/isolation profile and joining evidence |
| Distribution and compatibility | Exact private archives and source-hidden author kit now; first public identities/support/export/promotion decisions already have a separate packet | Promotion/publication of the first product SPI executes P1–P7, including actual product semantic evidence. Ordinary shared-library publication retains its applicable package/release gates and does not acquire the product P1 gate |

No missing generic mechanism was demonstrated for configuration-only updates.
Review found a narrower evidence gap: earlier history alternated executable
artifacts while changing settings, so it did not isolate a configuration-only
transition. The selected existing second transition now keeps the same verified
artifact and changes limit 5 to 6, with a distinct closure, useful result and
independently expected receipt retained through later orderly restart. Its actual
campaign result belongs in the ledger below. Ordering across unrelated points,
arbitrary nested data migration and universal asynchronous cancellation remain
conditional on a real selected profile; speculative abstractions would increase
the contract surface without reducing a demonstrated integration risk.

### Integration review and delivery ledger

| Round | Evidence and disposition |
| --- | --- |
| I0: current baseline and industry | Rechecked the merged PR #93 state, current GM/LMU/Central directions and the primary sources above; preserved the actual installed LMU cohort |
| I1: adversarial ordinary-use probes | F1–F4 reproduced against the current source/installed kit; exact observations and narrower ownership conclusions are recorded above |
| I2: independent design review | All four corrections were supported; review required a separate executable ABI successor and genuine signed old-ABI control, callback receiver checks, non-overridden settings, and same-generation/shared-parent native evidence |
| I3: implementation qualification | Joined strict qualification typecheck passed. The actual local author-kit producer/relocated consumer passed on Node 26.12.1: strict editable project, signed bundle, 28 semantic cases, installed A-to-B replacement, independent-process restart and wrong-unit refusal. Two independent source reviews found no remaining critical/major findings in the 20-file code patch. Hosted source campaign and final authenticated admission remain separate exits |
| I3a: evidence wording and config-only control | Documentation review narrowed the original synthetic metadata probe and kept product P1 separate from ordinary library publication. It also found that prior configuration changes were combined with executable replacement. The same-artifact limit 5-to-6 transition passed the joined local and hosted signed campaigns; fresh-process restart restores final A at limit 20 and preserves the intermediate transition's exact receipt |
| I4: hosted source and genuine admission evidence | Source `fca1ca98c335815883874b043fb17fff5807613e` passed run `49017677530`, attempt 1, on both selected runtimes. Collector job `150774042065` binds package job `150771561000`, steps 23–27. The 357-file source inventory digest is `51ad608891010813d5a2b4b7bdff156e343bb3b6df7d8e63be0f98f92662fcb1`. Five actual proof references and the corresponding policy fingerprint replace the preceding source's metadata; independent read-only review confirmed no changed authority, scope, inventory or release requirements |
| I5: independent source-hidden consumer | R4 used unchanged independently authored R3 sources against the actual new kit, with the producer checkout unavailable. Both original-project strict closures contained only 69 standard-library files, one installed contract declaration and two author files. The ordinary author passed signed semantics and installed A-to-B/retained-work/disable/remove/fresh-process restart; an inferred receiver-dependent method strictly compiled but failed the signed `ascii-over-limit` case with no success archive/receipt. Hosted artifact `16634414694` contains the byte-identical kit `8f3f587f6da163dc08ce7f71688dced3e0097595dfc00568435df8d3a87f34b2` |
| I6: environment failures and limits | R4's initial fresh install ended by `SIGKILL`; its cause is not established. A subsequent early CLI failure was traced to an unavailable default pnpm store in the restricted namespace; official consumer configuration fixed both original offline install calls and the unchanged CLI. These were retained failures, not successful qualifications. The first local Docs gate passed structural/quality checks and 8/9 cases but one child terminated without a normal status. One diagnostic replay preserved the original checks and recorded a different child ending by `SIGKILL` after 7.159 seconds, before its 120-second timeout; a later local structural invocation also exited 137. Who sent the signals is unknown. The exact-source full hosted Docs gate passed. No timeout, assertion, kit bytes or source was weakened to obtain these results |
| I7: final delivery | [PR #94](https://github.com/agent-teams-ai/extension-foundation/pull/94) records the final authenticated package-admission result, reviewed metadata head, applicable final-head checks, protected merge and resulting-main verification. Technical agent reviews do not constitute an independent human GitHub APPROVED |

## Owner callback and optional provider review, 2026-12-12

The owner requested another implementation review before widespread module and
feature adoption, allowing breaking corrections. The
[current bounded delivery](../architecture/plugin-delivery-plan.md#owner-callbacks-and-explicit-optional-providers-2026-12-12)
owns this work. Baseline EF is
`d18447e543f611a57671cc27c827b5fdc0917f5e`, the merged PR #94 tree. Three
independent technical agents inspected production composition, resource/update
ownership and the external author route. Their source reviews are not new E2E
or human GitHub approval.

### Observations and counterevidence

The public [owner predicate contract](https://github.com/agent-teams-ai/extension-foundation/blob/d18447e543f611a57671cc27c827b5fdc0917f5e/packages/core/src/features/contributions/contracts.ts)
does not specify a receiver. Both existing matchers capture declared fields
and invoke the predicate as a method of that partial copy. An ordinary owner
object with an additional `minimum` setting accepts `{ value: 8 }` directly,
but both production matchers refuse the same payload because the copied
receiver lacks the setting. The native Node 24.24.0 source probe reproduced
`invalid-contribution-payload`; an explicitly bound method succeeded. Node
type stripping is not strict compilation; the installed TypeScript control
is an outstanding implementation exit at this planning checkpoint.

The current [optional calculation](https://github.com/agent-teams-ai/extension-foundation/blob/d18447e543f611a57671cc27c827b5fdc0917f5e/packages/artifact-planner/src/features/artifact-planning/planner.ts)
checks the Host before the explicit peer map. A same-name Host capability can
therefore mask the caller's selected provider, including when the Host version
is incompatible and the peer version is compatible. This is an implicit
selection rule, not a proved violation of an accepted Host-first rule: ADR-0017
does not prescribe that precedence. The existing operations design is advisory
and must not be described as a superseding accepted ADR.

The same result uses the string `Host` for a Host provider, while release
identities permit a plugin literally named `Host`. Tagging the output removes
that collision without reserving another otherwise valid plugin identity.
The common installed corpus must demonstrate these observations with the real
WASM before claiming completed planner qualification.

Positive review evidence limits the change. The core already snapshots inert
metadata, keeps explicit revisions and refuses malformed supported payloads.
Catalog routing already chooses one authority and snapshots caller queries.
The existing Host covers domain-scoped native resources, retained work, capacity,
cleanup debt, same-artifact configuration and orderly restart. The author kit
already supports independent multi-file development without producer source.
No additional generic runtime, resolver or SDK defect was demonstrated.

### Narrow decisions and alternatives

P is incremental production/integration LOC and T is tests/fixtures, excluding
docs, generated output and evidence refresh. U/N/C denote direction confidence,
expected reliability for the selected profile and maintenance complexity out
of ten. Estimates are judgments, not measured availability.

| Decision and credible option | Benefit and counterargument | Estimate and disposition |
| --- | --- | --- |
| Receiver-free trusted predicate | Ordinary functions and closures have portable behavior; explicit binding remains available. Inferred object methods can still depend on `this` despite structural assignability | P=5–12, T=55–100, 0.25–0.75 day; U=9, N=9, C=2. Selected; test both runtime calls and declared receiver requirements |
| Bind every predicate to the original owner | Preserves implicit methods, but retains mutable owner objects outside the captured contract and introduces hidden lifetime/state semantics | P=5–15, T=65–110, 0.5–1 day; U=5, N=7, C=4. Rejected for this pure predicate boundary |
| Explicit peer map chooses the optional route | Reuses existing selection and rebind authority; same-name Host availability cannot silently change it. A missing selected peer remains absence | P=15–40, T=80–150, 0.5–1.5 days; U=9, N=9, C=3. Selected; no fallback and no installation |
| Refuse any Host/selected-peer overlap | Conservative but rejects ordinary coexistence even when the caller explicitly selected one provider | P=10–25, T=65–110, 0.5–1 day; U=6, N=8, C=3. Rejected; explicit intent already resolves the source |
| Add a separate optional input source selector | Could express future per-consumer routing, but duplicates the existing single capability-to-provider choice and adds conflict rules | P=70–140, T=130–230, 1–2.5 days; U=5, N=8, C=6. Deferred until a concrete per-consumer requirement |
| Tag the existing provider output | Distinguishes Host from any valid plugin identity and gives consumers a direct branch; nested object must be frozen | P=8–20, T=20–45, 0.25–0.5 day; U=9, N=9, C=2. Selected as part of v2, not another input selector |
| Reserve plugin identity `Host` | Keeps the old output shape but narrows otherwise opaque identities merely to preserve an internal sentinel | P=3–10, T=15–35, 0.25 day; U=5, N=8, C=2. Rejected; explicit result identity is clearer |

The receiver decision has two meaningful alternatives; a third abstraction
would add no useful choice. Estimates overlap and must not be summed as
independent work. One production core owner and one planner owner remain.

### Compatibility and falsifying cases

Core predicates declare `this: void`; both APIs invoke an extracted function.
Closures and deliberately bound class methods retain their own configuration.
Explicit receiver requirements fail strict installed declarations, but the
compiler is not claimed to detect every inferred receiver dependency. Carrier,
point and payload revisions keep their meanings. The selected private artifact
and migration note identify this owner-callback change.

Planner policy becomes `extension.artifact-planning/v2`, with adapter
`extension-artifact-planner-v2`. Manifest schema, SemVer and Rust solver stay
unchanged. A result provider is a frozen `{ kind: "host" }` or
`{ kind: "plugin", id }`; absent capabilities omit the provider. Callers must
explicitly rebuild v2 input from current owner facts and review its result;
changing the policy label on a retained v1 lock is not migration. Both old
input and old prior-lock policies refuse before the solver.

An explicit mapping uses only its selected plugin, including one already in
the required artifact closure. It never installs an optional peer. Without a
mapping, only Host inventory is inspected; unrelated selected providers are
not discovered automatically. Compatible, incompatible, absent and denied
remain distinct. A known incompatible route cannot fall back to a compatible
Host. Availability still conveys no execution grant.

Reuse the common installed Node/Chromium corpus for exact provider precedence,
missing/unselected peer, missing capability, incompatible peer, denied route,
plugin named `Host`, frozen provider output and P-to-Q/map-removal rebind
authorization. Independently assert policy/adapter literals and pre-solver
refusal of retired/future policies. Use the existing clean core consumer route
for undefined receiver, closure/bound method and captured callback preservation.
Then run the signed catalog/planner/artifact join and unchanged author/Host
campaigns before adopting their source-bound package evidence.

### Current review and execution ledger

| Step | Evidence and status |
| --- | --- |
| C0: baseline | PR #94 merged tree and resulting-main workflows verified; closed-PR identity refusal remains separately recorded |
| C1: independent source reviews | Three bounded reviews completed; one core callback failure reproduced, optional precedence/output ambiguity confirmed from source; no new Host or author-route defect |
| C2: decision critique | Independent review supports receiver-free callbacks, explicit optional route and tagged output; requires nested freeze, no fallback, rebind controls and v2 policy refusal |
| C3: implementation and installed qualification | Implemented in source `c52a06f954185bf3565a5eb066e1a1122b116707`: five production files changed by 21 added and 13 removed lines; seven test/fixture files by 191 added and 11 removed lines. No new runtime or scale result claimed |
| C3a: reproduced planner behavior | The baseline Node 26.12.1 probe used exact SemVer 7.8.5 and actual locked Rust 1.92 WASM. One native solve call returned incompatible Host version 1 despite an explicit selected peer version 2 satisfying the requested range. This confirms the source observation without a solver stub |
| C3b: focused implementation | Core clean/typecheck/build and 28 tests passed. Five strict isolated installed consumers passed with TypeScript 7.0.2; core archive SHA-256 `056af8f5c1fb85b99802fe8e9e2d1c663001e70cdd24e1d423a48ba3eccc7665`. Planner strict build and six real-WASM package tests passed; its cold installed Node campaign passed 86 common cases and 140 actual WASM calls, including retired/future pre-solver refusals, with archive SHA-256 `05c348e4fe9cd59730bbc78913f18d41b00d918de19c6d3af49ac4bd52da2b82`. Browser and joined hosted qualification remain separate exits |
| C3c: corrections and independent review | The first core installed fixture lost predicate narrowing when binding an explicitly typed receiver; an ordinary class method with explicit binding fixed the example without casts or compiler changes. A planner fixture typecheck started before catalog declarations were built and reported that missing dependency; the normal recursive package build, full fixture, tooling and qualification type checks subsequently passed. Two independent complete source reviews found no remaining critical/major issue in the joined core/planner change |
| C3d: retained local environment failures | The local browser campaign reused the exact successful Node archive, but Chromium refused its initial Unix socket with `EPERM` before browser cases could run. The local Docs gate passed structural/quality checks and 8/9 contract tests; one ordinary authoring child reached its unchanged 120-second timeout. Neither attempt is a complete PASS. No socket restriction, timeout, assertion, browser argument or source was weakened. Exact-source hosted browser qualification passed, and hosted Docs job `150800144405` passed all 9 cases, including the locally timed-out scenario. These hosted results do not retroactively explain the local timeout |
| C4: hosted source and genuine evidence | Exact source `c52a06f954185bf3565a5eb066e1a1122b116707` passed [run `49026465602`](https://github.com/agent-teams-ai/extension-foundation/actions/runs/49026465602), attempt 1. Collector `150803051125` binds the successful package job `150800031282`, proof steps 23–27. All five records match the independently recomputed 358-file source digest `364c9eb81586fa92bb32746ad4e993d88b51ebdd2995b66b6ecf1fe2c1de51ec` and package-specific conformance fingerprints. The hosted planner archive is `ad541f9e4ddb10b770a7c2ead761faf56f8cf44f6990d8a8ae4609f27f0728d6`; the collector reference records these actual hosted bytes rather than the earlier local archive. Node 26 qualified the five installed core consumers, actual Node/Chromium planner, signed install/GM/LMU, ordinary author and finite native Wasm; Node 24 reused the retained cohort in its existing joined campaigns. The actual cross-runtime byte-comparison step passed |
| C4a: archive comparison | The actual hosted artifact ZIP digest was verified before comparing planner archives. Of 28 files, 27 are byte-identical; only `dist/solver.wasm` differs. Its 16 embedded Cargo source paths have a local prefix 28 bytes longer than the hosted prefix, accounting for the observed 448-byte size difference. This identifies build-location sensitivity, not complete binary equivalence. The hosted archive has its own successful 86-case/140-call campaign in each selected Node and Chromium environment, including two actual browser Worker closures; admission uses those hosted bytes |
| C5: final review and delivery | The five genuine references and policy fingerprints replace stale evidence; authority, source selection and required checks are unchanged. The metadata-only follow-through preserves the qualified source digest. [PR #95](https://github.com/agent-teams-ai/extension-foundation/pull/95) records final authenticated admission, exact reviewed head, applicable checks and protected delivery. Technical agent review is not independent human GitHub APPROVED; merge and resulting-main success require separate observation |

## Editable project integration review, 2026-12-13

The owner now needs a foundation that projects can directly compose and edit,
before adding concrete product features. Supported EF publication belongs to a
different agent. The baseline is merged PR #95 at
`53cd5f334578bbccd189a8418365b97284fd567e`; prior completed R1–R6 work is not
counted as new remaining work. The bounded implementation and acceptance owner
is the [project integration plan](../architecture/plugin-delivery-plan.md#project-integration-foundation-2026-12-13)
in [PR #96](https://github.com/agent-teams-ai/extension-foundation/pull/96).

### Demonstrated gaps and selected boundaries

Three independent audits found a specific missing join. Signed catalog/planner
qualification and the useful GM/Effect/LMU Host were separate journeys, while
the generated author kit delivered a compiled TEST Host. A project could not
take the supplied editable composition, select actual signed releases and
carry its own installation/configuration basis into that same useful lifecycle.
This does not establish a need for a second catalog, updater or generic SDK.

The selected change extends the existing private kit with source and an exact,
independently installed LMU 0.4 cohort. It keeps the historical LMU 0.2 Host in a
different manifest, lock and installation root. The actual planner owns artifact
selection; literal GM declarations own executable wiring; Effect owns the
native scope; LMU owns generation admission, retained calls and update handles.
The small project owner supplies current basis, head, original receipts and
effect reception. It is an editable finite reference, not a new service.

Two small library type corrections support ordinary composition. The core can
infer the payload union of an actual tuple of independently owned points while
retaining explicit generic callers. Artifact authorization and validation
declare the receiver-free calling convention already used at runtime. Neither
change adds a registry of all feature types or changes runtime dispatch.

| Question and credible alternatives | Selected result and falsifier |
| --- | --- |
| Document the separate journeys, copy a TEST Host, or join existing mechanisms in editable source | Join them in the existing kit. An external strict compiler and relocated consumer must use ordinary public roots without a producer checkout or TEST Host dependency |
| Generic integration package or literal project composition | Keep a literal Review composition until a repeated reusable mechanism is demonstrated. No sixth production package or new update coordinator |
| Check configuration only before preparation or in the existing publication operation | Capture it before suspension, then compare basis and expected head when atomically publishing head and original receipt. A changed basis with an unchanged LMU head must reject delayed publication |
| Bootstrap-only candidate inventory or project-owned current selection | Capture a synchronous resolver from the project's existing state. A genuinely new selection created after startup must update through the same LMU operation |
| Share one dependency installation or isolate retained and current cohorts | Separate 0.2/0.4 manifests, locks and roots; exact archive identities and local compiler resolution must reject accidental parent/cohort inheritance |
| Treat successful disposal as proof of all cleanup or retain the original native outcome | Retain the actual file owner and its first finalizer result. Failed readiness followed by successful outer disposal must not erase a refused file close or release its permit |

The metadata profile validates and retains both Review and Quota declarations.
The literal runtime graph exposes Review and its finding receiver; it does not
invoke a scheduler or enforce quotas on Review calls. The separate author
conformance journey exercises all three `admitQueue` cases. Metadata
requirements, artifact dependencies and callable GM slots remain different
contracts. The source guide now states this distinction explicitly.

The PostgreSQL recipe reuses the existing LMU adapter and these same narrow
preparation/compatibility ports. The new orderly in-memory witness does not
qualify atomic durable project publication, crash reconstruction or a product's
grants. Borrowed project data remains with the project, and cooperative local
JavaScript is not claimed to provide hostile-code isolation.

### Review findings and concrete corrections

| Finding | Correction and discriminating control |
| --- | --- |
| A pre-preparation revision check leaves a later publication race | The existing owner operation compares basis and head and commits head/receipt without suspension. Pause actual preparation, change the project basis while retaining the head, then require the original publication refusal and receipt |
| Caller-owned planner output or configuration can change after selection | Copy scalar configuration and callbacks before awaiting; retain the full copied/frozen actual planner result and exact artifact bindings. Mutating the caller and a legitimate mutable planner wrapper cannot change the selection |
| A fixed startup candidate array prevents later releases/configurations | The captured resolver reads the project's current selected snapshots. The signed scenario creates and activates a same-artifact/new-configuration selection after startup |
| A domain/generation file key collides across separate installations | Include captured installation identity in the existing native key for the new project. Two real installations with the same local domain/generation and physical parent remain independently useful |
| A synchronously throwing close can be called again and appear successful | Store the original initial cleanup promise before invoking foreign close. The control requires the identical original rejection and exactly one close call |
| Failed readiness can hide a failed file finalizer behind successful later disposal | Create native custody before acquisition; reserve its one literal file slot; capture the actual descriptor close and permit owner. Retain the full original finalizer result and merge independent disposal debt. The original file and permit remain owned after refusal; emergency physical teardown never rewrites the report |
| Generated cold CLI accidentally imports a producer-only YAML dependency | Separate packet readers/checkers from the producer/installer module. The generated CLI external import inventory is exactly `node-or-bun`, `node-or-bun/node` and `esbuild` |
| Nested packet identity was checked after dependency installation | Compare the captured project facts before copying or installing, then verify finite packet membership and unchanged lock bytes |
| Root-owned qualification imports back into the fixture create a package cycle | Keep the three qualification/facade sources inside the existing fixture package, retain the producer/profile helpers in the repository test boundary, and approve only the fixture's existing planner public root. The emitted cold packet bytes are unchanged; no root LMU dependency, package-cycle permission or source exclusion is added |
| Reconstructing a stored generation can reuse a marker left after orderly file close | The optional PostgreSQL recipe now requires fresh scratch before constructing each new session's ports, while retaining the stored identities. Actual LMU 0.4 attachment reconstructs its stored candidate, and the Review finalizer closes but does not unlink its exclusively created marker. Old owned resources and cleanup debts remain authoritative; this documentation correction does not claim an executed PostgreSQL restart campaign |

The native correction follows the actual Effect 4.1.4 build-failure path:
the failed Layer closes its child scope before the later outer runtime disposal.
That later disposal can succeed after the original file finalizer failed.
The earlier bridge therefore lost information. The fix retains ownership at
that existing seam; it does not patch Effect or LMU, infer custody from counters,
retry the native close, or add a general resource-tracking subsystem. Successful
file cleanup includes the real permit release, and independent disposal errors
remain separate debts. Raw graph callers preserve their thrown-finalizer
behavior when no preparation captures the report.

### Execution ledger

| Step | Evidence and limits |
| --- | --- |
| P0: plan critique | Three independent audits and a revised plan preceded tracked implementation. The basis/head publication race, capture ordering and separate cohort roots were corrected before dependent source work |
| P1: ordinary type contracts | Core 28/28 and Node artifact 15/15 tests passed; five strict installed core consumers and installed artifact declarations passed with TypeScript 7.0.2 and `skipLibCheck: false`. Existing explicit generic callers and incompatible type refusals remain |
| P2: initial integrated source | Source `cfaa909eda442cf7f886ea0d253e9a4c78bf94e2` reached the new actual signed project in hosted package qualification after the retained author/composed/aggregate/restart scenarios. The new failed-initial-cleanup assertion rejected the false complete report. This run is a failure and supplies no admissible conformance proof |
| P3: corrected native outcome | Source `d28ea1833acdcb8fc67d3c10b4d3fd87de5583a0` passed a focused genuine signed campaign using its previously cold-installed exact cohort and strict public declarations. All normal selection, held-A/new-B, configuration-only, stale-publication, receiver-revocation, installation-isolation and removal assertions passed. The unchanged initial-close control observed incomplete cleanup, one original close attempt, the retained descriptor and retained permit; physical test teardown did not change that outcome |
| P3a: independent native discriminators and source review | All four real-file/Effect combinations passed: failed/ready preparation with successful/failed original cleanup. Successful cleanup reports zero debts; failed cleanup reports exactly one original debt, one attempt and the retained permit. Clearing observations or replacing the later file-close method cannot change the captured result. The borrowed descriptor stays open. Independent complete-diff/guide review and focused custody review found no remaining material issue within the literal profile; technical agent review is not human GitHub APPROVED |
| P4: retained environment failures | A local complete author-kit attempt hit the unchanged old composed-process deadline during execution contention. A later cold installation was killed by the environment. Docs structural/quality checks and 8/9 contract tests passed, but one disposable authoring test reached its unchanged deadline. These attempts remain failures; no timeout, assertion, required check or permission boundary was weakened |
| P4a: complete source ownership | The mandatory changed-work gate first found omitted source classifications, then the actual cross-package cycle. Source `a21e3f86148818f05498fd813e59c5f24f1e4b37` relocates only qualification ownership and updates the explicit producer path. Independent review approved the directional boundary; the actual Foundation source-dependency and full policy checks report zero diagnostics. Comparing the generated facade and unchanged harness confirms identical cold qualification bytes |
| P5: complete hosted source | Source `a21e3f86148818f05498fd813e59c5f24f1e4b37` passed [push run `49040243337`](https://github.com/agent-teams-ai/extension-foundation/actions/runs/49040243337), attempt 1. Package job `150844661292` passed the actual installed core, Node/Chromium planner, signed GM/LMU/author/source-kit and finite native Wasm campaigns. The retained Node 24 campaign and cross-runtime archive comparison passed. Collector `150847168522` emitted all five genuine references for proof steps 23–27; every proof matches the independently recomputed 379-file source digest `61481437572fe85882a2d6518f9b1aa3ab94e11d3def686cef1ba3ec3583e23b` and its own conformance fingerprint |
| P5a: documentation and final source review | Hosted ordinary Docs job `150844768357` passed all 9 tests, including the locally timed-out authoring case. This does not retroactively turn that local failure into success. The separate trusted Docs controller moved during its run and correctly required a fresh snapshot. Complete independent source review of `a21e3f8` found no material omission; source movement and metadata delivery still require their own gates |
| P6: admission and protected delivery | The metadata-only follow-through copies the five actual collector references and source revision and updates only corresponding conformance/artifact fingerprints. Source identities, policy scope, workflow identity and required checks remain unchanged. The separate authenticated final-head admission, final checks, protected merge and resulting-main outcomes are tracked in [PR #96](https://github.com/agent-teams-ai/extension-foundation/pull/96); technical agent approval is not human GitHub APPROVED |
| P7: PostgreSQL recipe correction | Independent review after PR #96 verified the retained-marker omission above. [PR #98](https://github.com/agent-teams-ai/extension-foundation/pull/98) adds the fresh-scratch precondition without runtime changes. Its shipped README is a selected source input, so source `27c744b160fda6542213602555ddb145cef74add` passed a fresh complete [push campaign `49044559848`](https://github.com/agent-teams-ai/extension-foundation/actions/runs/49044559848), attempt 1, with all five genuine collector references. The independent 379-file source digest is `b632667a04b417892956f32754aba52e7b903d271f941bf6bf6c8745c97af011`; the library archive digests remain unchanged. Final admission and delivery outcomes are tracked in PR #98; this proves the corrected source kit, not PostgreSQL restart behavior |

## Contract-first adoption review, 2026-12-14

**Owner priority:** before mass greenfield module/plugin authoring, settle the
developer-facing contracts and integration experience. Breaking changes are
allowed before adoption when a concrete benefit is demonstrated and the
affected owners, consumers and migration are identified. Ordinary trusted
TypeScript and explicit extension points are the primary profile. Additional
Wasm/Extism execution, hostile-code containment, catalog service and very
large catalog capacity are not current priorities. Preserve their existing
evidence and boundary design; do not widen their claims or turn them into
adoption prerequisites. Browser and Desktop remain important where author
contracts or portable application behavior differ, not as a reason to invent
another loader. This is a proposed contract review successor, not a new
accepted public SPI, a production Host admission or permission to edit the
other owners' source. The owner permits the useful breaking correction,
not speculative rewrites.

### Baseline and confirmed findings

- EF main `c581208a70f3983e15621591784f5ad637648ab0`: #107 and its four
  resulting-main campaigns passed. GM main
  `f2810bdea9f98e6896313cfe105f8a5653654067`, LMU main
  `52f3f7f323575d3974137f156b23b34e5d63bfde`. LMU 0.5.0's
  [release](https://github.com/agent-teams-ai/live-module-updates/actions/runs/49307751613)
  succeeded at this observation. Verify its actual registry receipt before
  rebasing the prepared EF #108 browser consumer. GM #289–#292 are existing
  owner lanes; do not duplicate their diagnostics/resource/observation/CI work.
  EF #97 owns ordinary 0.1.0 publication and API baselines. Orchestrator #174
  is a separate product-owned admission candidate, not a test substitute.
- The existing heterogeneous matcher overload improves inference, but its
  result erases the relation between exact tuple and payload. The actual
  editable project re-runs Review/Quota predicates after successful admission.
  Against the retained installed core archive
  `ad682d9b96cab2690ea988d59396f10bcfde41cdeb30352a8d9a46a668ade87c`,
  strict TS 5.8.3 reports TS2339 twice after ordinary exact point/contract
  selection. A bounded type-only correction plus one projection removes
  that repeated validation without adding a registry or changing the carrier.
- The selected payload is deeply frozen at runtime, but an owner predicate
  may name a mutable nested payload type. Strict compilation accepts
  `payload.nested.names.push("mutate")`; actual retained code throws
  TypeError. Treat this as a separate contract defect, not a sandbox issue.
  Decide the selected-payload readonly type with migration of real callers;
  do not change author-owned input data merely because accepted snapshots
  must be immutable.
- Two malformed, separately named contributions return the same
  `invalid-contribution-payload` refusal without identity. The existing
  reason union is useful but insufficient for debugging many independent
  authors. Add bounded data-only attribution after the decoder knows a safe
  identity; preserve the reason and never expose raw payload or thrown errors.
- Local candidate checks: exact original point-contracts Git blob
  `986d92368737f55bbc07f2b8900f4e2356cdf7ce`, matcher
  `b8b11a38be845289c3f098d3502e25f2a6fb2129`; the modified source compiled
  against actual retained declarations on TS 5.8.3. Ten runtime observations
  and seven expected type errors passed: exact five-coordinate projection,
  revision/operation separation, retained row/order, frozen list, no validator
  replay, empty unmatched projection and conservative erased/widened types.
  The test uses Node 22.16.0 outside the supported runtime cohort. This is
  discriminating local evidence, not the mandatory installed TS 7.0.2
  Node 24/26 and Chromium campaigns.

### Selected direction and rejected alternatives

Keep one semantic contract owner per capability. Pure author contracts have
no infrastructure dependency. GM describes typed provides/slots and composes
a selected graph; EF checks inert contribution/artifact/compatibility facts;
LMU retains the chosen generation, original work and receipts. Actual Host
owns state, configuration, effects and authorization. Do not unify these
different revisions by giving them the same version or one global context.

The initial correction retains `matchPointContributions` and its existing
wire/data results, derives correlated selected types from literal owner
tuples, and adds `contributionsForBinding` as a pure projection of already
admitted rows. An explicit broad generic continues to work. Filtering raw
unknown data never grants a concrete type; exact support still comes from
the matcher, and selection is not authorization. Reject a new global
registry, a duplicate validator per point, a flat duplicated wire identity,
and a result method backed by hidden mutable global state. A separate
owner-identity handle is unnecessary for this observed type problem:
the projection narrows only the input union, not from the requested
validator's claimed return type. Preserve required counts and the explicit
owner semantics in the actual consumer.

Existing operation design and CMS remain authoritative. For a new plugin
that uses an existing point, the extension author should edit only its own
implementation, declarations, tests and package. The consuming owner selects
it through configuration. Adding a new point requires a deliberate change
in that feature's owner, not in every sibling or in EF/GM/LMU. Adding a
new provider for an existing GM slot may require an explicit group or
binding change at the composition root; do not promise discovery by magic.
The small amount of declarative glue is necessary to preserve control.

Primary comparisons revisited on 2026-12-14: [Backstage extension points](https://backstage.io/docs/backend-system/architecture/extension-points/)
favor narrow typed points in separate contract-bearing packages; reuse
this separation, not its startup-only lifecycle. [Backstage modules](https://backstage.io/docs/next/backend-system/architecture/modules/)
have a deliberately bounded registration phase; our live generation must
retain its different lifetime. [VS Code proposed API](https://code.visualstudio.com/api/advanced-topics/using-proposed-api)
demonstrates keeping experimental author surfaces outside stable support;
do not publish unstable semantics as promised stable SPI. [OSGi role-aware
versioning](https://docs.osgi.org/whitepaper/semantic-versioning/040-semantic-versions.html)
distinguishes caller and provider evolution; keep our existing exact GM
revision policy rather than transplanting Java ranges. [Pluggy hooks](https://pluggy.readthedocs.io/en/stable/)
distinguish call aggregation and wrapping; our explicit ordering and
same-generation continuation rules remain stronger than registration order.
These are comparative design evidence, not dependencies or proof of our
implementation.

### Fifty-point critical review ledger

Each numbered row is a separate review question and observable acceptance or
revisit trigger. **Retain** means the inspected contract already establishes
the stated boundary, not that every future application is qualified.
**Fix** means a demonstrated issue or specific required correction.
**Probe** means require a falsifying installed observation before changing
an interface. **Defer** means not necessary for this pre-adoption profile.
These are fifty structured review checkpoints, not fifty independent agents
or fifty completed native executions.

| ID | Review axis and current disposition | Falsifier or next exit |
| --- | --- | --- |
| 01 | Retain: pure semantic port has one feature owner | An independent author compiles using only its contract, with no Host, EF or GM runtime import. |
| 02 | Retain: GM composition, EF artifact admission, LMU lifecycle stay separate | Refuse any proposed second graph compiler, registry, permission store or lifecycle engine. |
| 03 | Retain: a capability is not a plugin category | Add a new owner-defined point with no change to a neutral category enum or shared union. |
| 04 | Retain: feature/sub-feature boundaries and explicit republication in CMS | Add a sibling consuming only the visible contract; a private sub-feature import and dependency cycle must refuse. |
| 05 | Probe: small reusable modules versus separate deployable packages | Compare ordinary internal feature and independently distributed contract/implementation; split only a real version/ownership boundary. |
| 06 | Fix: heterogeneous matcher loses the binding-to-payload relation | Initial source candidate projects literal exact bindings without a cast or revalidation; widened/erased input stays uncertain. |
| 07 | Fix: selected metadata type can allow mutation of frozen nested values | Positive immutable consumption and negative array/record mutation compile checks; explicit copy for a caller needing editable data. |
| 08 | Retain: receiver-free synchronous owner predicates | Ordinary closures and bound methods pass; promise, non-boolean return, wrong receiver and malformed carrier refuse. |
| 09 | Probe: exact owner tuple versus literal author declarations | Independently declare two payload revisions and two operations for one point; no inferred conversion or central type union. |
| 10 | Fix: reason-only refusal lacks safe contribution attribution | Two invalid named entries get distinguishable bounded coordinates; malformed input has no unsafe echo; original reason retained. |
| 11 | Retain: GM contract descriptors and exact revision tokens | Wrong slot revision refuses before a factory effect; do not derive a GM revision from an EF payload revision. |
| 12 | Retain: independently derived feature maps and separate interface bases | Duplicate incompatible capability IDs fail the existing CMS/type rules; one new feature does not edit all maps. |
| 13 | Probe: builder ergonomics for ordinary functions and modules | Implement a small pure feature and a second provider; count boilerplate and required edits; no hand-written wire tokens or global container. |
| 14 | Probe: composition diagnostics at scale, coordinate GM #289 | Real missing/ambiguous/cyclic slot failures name the affected owner and binding with safe actionable context. |
| 15 | Probe: native resource scope before construction, coordinate GM #290 | A declared required scope without actual owner refuses before acquisition; ordinary resource-free factories stay ordinary. |
| 16 | Retain: Configure is inert preparation, not runtime registration | Same artifact with new effective configuration yields a new admitted identity; stale basis refuses before publication. |
| 17 | Retain: Add cardinality, order and conflict are point-owned | Add two independent providers and remove one; explicit same-key/ambiguous-order refusal and sibling preservation. |
| 18 | Probe: Observe must not alter or hold the foreground result | Qualify the selected bounded delivery, error, ordering, disposal and optional omission using the observation owner, including GM #291. |
| 19 | Retain: Decorate uses an explicit same-generation suffix | Hold old call during replacement; next executes in its old chain, cannot escape/reenter by accident; declared short circuit only. |
| 20 | Retain: Replace selects one permitted provider, not arbitrary replacement | Multiple replacements or wrong contract refuse; protected invariants and authorization are outside replaceable points. |
| 21 | Retain: artifact, install, point, contract and generation identities differ | Same name/new digest and same artifact/new configuration remain distinct; no identity derived from a mutable tag. |
| 22 | Retain: owner-specific required/optional semantics | Optional absence is observable; malformed known payload, wrong operation or authority denial cannot disappear as optional omission. |
| 23 | Probe: owner-local identity mapping should not be repeated glue | Compare two real adapters: derive metadata/descriptor coordinates only where one owner meaning is identical; explicit checks for independent axes. |
| 24 | Retain: signed artifact requirements do not become callable GM slots | One inert dependency shared by two plugins; exact closure verified, no transitive capability or permission inference. |
| 25 | Probe: large project with many extension points | Partition admission by actual artifact/point owners; existing 64-binding batch refuses oversize; no global all-project registry or silently changed limits. |
| 26 | Retain: stable caller facade versus generation-bound provider | Held A and useful B use their own captured inputs, resources and continuation; new callers see B. |
| 27 | Retain: business errors, infrastructure failure and refusal are separate | Typed owner outcomes survive ordinary call; unknown commit is reconciled with original receipt, not blind retry. |
| 28 | Probe: ordinary finite invocation and cancellation ergonomics | Author needs only a narrow meaningful cancellation port when required; actual work settlement and release remain distinct from a request to cancel. |
| 29 | Retain: publication authority and effect authority are separate | Selection and a valid signature do not grant access; current protected receiver denies stale effect, including held A. |
| 30 | Probe: nested data, borrowed handle and escaped work types | Demonstrate a real owned DTO and borrowed adapter; no blanket clone, global task owner or implicit iterator/stream ownership. |
| 31 | Retain: state custody is product-owned | Remove/disable/restart preserves borrowed data; user data deletion needs a separate explicit owner operation. |
| 32 | Probe: state schema evolution and rollback compatibility | One old retained caller and a new provider exercise distinct schema views; incompatible migration refuses, no silent reset or generic migration engine. |
| 33 | Probe: UI extension point shape before frontend adoption | Owner-specific render intent/command/state contract works in two adapters; no React/Electron/DOM types in the pure semantic root. |
| 34 | Probe: subscriptions, UI focus and lifecycle | Mount/unmount and A-to-B teardown on a real selected renderer; scope owns listeners; no promise that all editor/IME continuity is automatic. |
| 35 | Defer: hostile-code containment, extra Wasm ABI and full browser executable loader | Preserve existing trust limitations and finite qualification; do not hold ordinary trusted TypeScript authoring for these profiles. |
| 36 | Retain: separate role-aware package/API, semantic and wire revisions | Old callers, old implementations and new callers compile and execute independently where support is promised. |
| 37 | Fix: coordinate the public API baseline with EF #97 | Actual installed declaration extraction and genuine version/migration classification before adopting any new author surface. Do not alter the release branch here. |
| 38 | Probe: legacy schema-1 matcher versus canonical schema-2 authoring | Keep historical reader tests; measure actual usage before removal. Do not advertise two competing default author paths. |
| 39 | Probe: explicit supported revision windows and migrations | Same tuple identity must never silently change meaning; old signed bytes and old source are different tests. |
| 40 | Retain: exact archive and toolchain evidence | Node 24/26, TS 7.0.2 NodeNext and Bundler, and applicable portable browser paths use public roots, exact bytes and no checkout fallback. |
| 41 | Probe: cold independent authoring | Use existing source-hidden author kit and a second unrelated semantic feature; no internal Host import, test global or manual type cast. |
| 42 | Probe: new greenfield module plus plugin author workflow | Start from a clean project and add a new extension point/provider, then modify, test and update; record actual changed files and commands. |
| 43 | Probe: diagnostic quality and IDE use | Deliberate wrong tuple, missing dependency, invalid payload and incompatible revision should be understandable without reading library internals. |
| 44 | Probe: scaffold and copy-paste cost | Compare existing Foundation/CMS templates and examples before writing generator code; use existing scaffold owner. No mandatory new SDK package. |
| 45 | Probe: developer productivity metrics | Count authored glue, edit locations, compiler errors and commands; independently measure human first-use only if actually run, not from CI duration. |
| 46 | Probe: 10/100/1,000 compile-time module census | Use exact supported compiler and measured bounded graph shapes; record cold/warm time and peak memory, not a claim of production catalog capacity. |
| 47 | Retain: existing bounded planner and resolver ownership | Keep exact plan, conflict/refusal and budget controls; larger catalog service is deferred unless a concrete author contract requires it. |
| 48 | Probe: cross-target author surface and EF #108 | Use actual released LMU browser adapter and EF/GM composition; no new storage API. Finish browser join after contract-source rebase. |
| 49 | Retain: release and review gates | Keep all exact-head checks, admission, public API and review gates; prove on resulting main. No bypass or false independent approval. |
| 50 | Fix: pre-adoption acceptance must be observable rather than percentage-based | A small real-world-shaped feature is extended by independent authors through Add, Observe, Decorate and Replace; ordinary project code, pure contracts, lifecycle and compatibility all pass the applicable installed gates. |

### Delivery plan and acceptance boundaries

The current assignment selects the first narrow correction, not a new
platform. Follow-up corrections are proposals with discriminating acceptance;
do not silently widen scope or preempt the other owners.

| Batch | Owner and change | Handwritten production / qualification LOC | Complexity / target reliability / confidence |
| --- | --- | --- | --- |
| C1 | EF typed binding projection; update real editable consumer, existing packed point/revision corpus and author guide | 35–65 / 70–130 | 4 / 9 / 8 |
| C2 | EF selected metadata readonly contract and bounded refusal attribution; first settle exact result shape and affected callers | 50–150 / 100–250 | 5 / 9 / 7 |
| C3 | EF/GM/LMU owner-local contract and identity mapping audit, explicit operation/lifetime rules; extract only demonstrated repeated semantics | 0–150 / 100–300 | 6 / 9 / 6 |
| C4 | Existing source-hidden author/project fixtures: two independent features, all four operations, new project ergonomics, compile growth and negative tests | 0–120 / 300–650 | 6 / 9 / 6 |
| C5 | Release owner and Foundation API gate: role matrix, retained compiled author and migration; coordinate #97, exact GM/LMU cohort and #108 | 0–100 / 100–300 | 5 / 9 / 6 |

Ranges are incremental estimates, not quotas or time guarantees, and exclude
already delivered lifecycle, release and real product work. Do not add all
estimates to old R1–R6 or P0/P1 plans. C1 should be one coherent source
change; review the code and actual package evidence before proceeding. C2
can be coordinated with C1 if evidence warrants one combined qualification,
not by removing tests.

C2 candidate: keep the author DTO unchanged and map only selected metadata
to recursively readonly types, preserving primitive and tuple identity. The
schema-1 selected type receives the same correction because it already exposes
a recursively frozen snapshot; its failure carrier stays unchanged. For
schema-2, entry-specific refusals include frozen, validated identity coordinates
only. Batch-level refusals retain the original reason-only shape. The installed
type fixture covers mutable author data, nested arrays, tuples, explicit generic
callers and diagnostic discrimination; runtime fixtures check distinct entry
identities and malformed-input omission. The local type model passed strict
TypeScript 5.8.3; this is not the supported installed compiler or source gate.
The initial hosted run identified a generic TEST transport adapter still
claiming mutable payloads and a test using computed property access. The
adapter now derives its selected and refusal types from the core decision;
its independent transport bounds and omission shape remain unchanged. The
existing source-safety gate is unchanged.

Other owners retain their own PRs; share concrete findings, not extra
mechanisms. Coordinate release #97 before baseline
publication, and rebase the prepared browser batch only after this API
choice, preserving its existing actual runtime assertions.

**Go/no-go before bulk authoring:** source-independent strict installed
examples demonstrate that ordinary module and plugin authors can use the
pure owner contracts, add a provider without changing the foundation or
unrelated features, and select it explicitly without a shared payload union,
unsafe cast, repeated validator or giant registration context. Every
compatibility, cardinality, effect, lifetime and state promise has a named
owner and negative control. Review API changes against old callers and
implementations; only demonstrated breaking improvements justify migration.
Record the exact author surface and supported cohort before greenfield
product adoption. This is the baseline for trusted TypeScript projects,
not permission to declare stable public SPI or complete additional runtime
profiles. Preserve the existing release and admission procedures.
