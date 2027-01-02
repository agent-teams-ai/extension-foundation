---
id: qualification.e6-independent-author-0.3.0
type: qualification
status: active
owner: architecture/tooling
summary: Two synthetic independent-author passes (three tasks each) on the published 0.3.0 archives, with the corrections each author needed, the documents that were wrong or missing, and the remaining E7 gates with their commands.
related:
  - ADR-0033
  - ADR-0027
---

<!-- cspell:words ETARGET EUNSUPPORTEDPROTOCOL EBADENGINE openHost -->

# Independent author on the published 0.3.0 archives (E6 shape)

## Scope

[The E6 card](../architecture/plugin-platform/fixtures-and-end-to-end.md#independent-author)
asks for two fresh agents that never saw this repository, each in an empty folder
with the published archives and documents, completing the same three requests.
This record is the **synthetic shape** of that gate: two fresh agent sessions on
the same macOS host, each with its own empty folder, using only the npm archives
and the documents listed below. It is not the formal E6 closure: the two authors
shared one machine, no repeat pass was run after the documentation corrections
below, and both still needed manual corrections.

The published archive identities were verified before the passes and equal the
E5 record ([release eligibility](host-and-kit-release-eligibility.md)):

| Package | Published `0.3.0` archive sha256 (downloaded 2027-01-02) |
| --- | --- |
| `core` | `3e29fae42d7837439514d09d26af44d580b11714d06b64960b25328d48b5e6d1` |
| `catalog` | `492a70fbd6d8e48029902f77e26334eec0a72a50a594a971c1eba0b2931db05c` |
| `node-catalog` | `e732f2bff875fedf697f697937e498e95b953d491b313042ca05a500fe22f3cf` |
| `node-artifact` | `2066caceb95f340717b29662602a21b6308795a72b30dc2cbacc15e57db799e6` |
| `artifact-planner` | `7cb37cc0043789c787f3c6d404c2e6988a626e3ce3471b7f223bab6eb9ca5d9b` |
| `host` | `a9b6ca3dbc6c7dc29269ba694df8215f11ea0b975933abf34d0bf680c0528168` |
| `kit` | `c336117e25a4c7fff6ec0d2e6399028b729d0709180b55d94c97648aa07e663d` |

Environment: macOS arm64, Node `26.11.1`, npm `10.9.4`. Each author installed
`@extension-foundation/core@0.3.0`, `@extension-foundation/host@0.3.0` and
`@extension-foundation/kit@0.3.0` from npm (the installed `kit/dist/cli.js`
sha256 `5644ab7cd2d986733d06a3fbb0f9f62aae48ae7fdb8a9de967cc7fed31ec5fd5`
equals the published tarball). Documents supplied to both: the three package
`README.md` files shipped in the archives, the
[consumer project guide](../architecture/consumer-project.md) and
[changing stored data](../architecture/changing-stored-data.md). Neither author
opened the repository or its tests.

The three requests, in plain words:

1. a tab, a command and stored data with one permission;
2. an extension of another plugin that adds a rule and changes its tab;
3. a move of the first plugin to a changed contract.

## Results

Both authors passed all three tasks: `extension-kit check --trust-project` was
`ok` and the scenario ran (a `try` result and, for the Host path, an `openHost`
application that installed the archives, asked the permission and observed the
use and the refusal). Each authored its own synthetic plugins.

| Author | Task | Result | Corrections | First wrong assumption | Final archive sha256 |
| --- | --- | --- | ---: | --- | --- |
| A | 1 | pass | 5 | a need declared on the operation is simulated by `try` `permissions: "yes"` | `acme/board` 1.0.0 `82413e4923295b59ccd124ee35aff4176c393bb7ebf8c821e59659a70c3a217e` |
| A | 2 | pass | 5 | `addNote.check` only exists when the owner allowed `allow: ["check"]` | `acme/review` 1.0.0 `403a539b7780e502a898e90f3301f0d21e71bc8dddd01abb4f4f325490bb4f90` |
| A | 3 | pass | 0 | none materialized | `acme/board` 1.1.0 `b92535ebb5e8ded55b3e64b8e775fdafd37652c8c3126978585e995cdf6f06fe`; `acme/review` 1.1.0 `2dc15ec50d15ba7a373352d319ce988db58bf343e693eefa89bb14a93aa94cdf` |
| B | 1 | pass | 5 (+2 setup) | a need declared on the operation is simulated by `try` `permissions: "yes"` | `acme/notes` 1.0.0 `bd8f55e3aa46a0d164ad7ad6a58b3545ee0e16f4fc1bda7253a2684e68013cdb` |
| B | 2 | pass | 2 | a contract exported from `definePoint` is a `Place` with only `add`; `.change` needs an owner `Item` | `acme/reviewer` 1.0.0 `f585b6dc2d8f6007d25dc07c2d1456e22e7eda7337e37dec0518a2ac6338ace8` |
| B | 3 | pass | 0 | none materialized | `acme/notes` 2.0.0 `a27a2e06a626c99ba0ad0d2563f1a4612b4ba1d785d5290964ce163a150afa22`; `acme/reviewer` 1.1.0 `6de70ac42277f4d917607b511404e51a56475845b3261c9af98769e96ac7db84` |

Both authors stayed within the five-correction bound of the card, and neither
asked a developer a question. Elapsed time per task: A 4:06, 3:36, 2:41;
B 11:43 (including ~5 min shared setup), 3:10, 1:45.

Task 3 was also checked negatively: removing the governed `steps` entry from the
new state made `check --against` answer `state-needs-step` for
`acme/notes/count`; restoring it returned `ok` (author B).

## What failed on the published 0.3.0 bytes

Both authors hit the same setup failures before any task; both also found
documentation that contradicts the observed behavior. Each item names the
document that needs the correction. `packages/*/README.md` changes need a
changeset (they change the published archive bytes).

1. **The kit writes a manifest that cannot be installed.** `extension-kit create`
   in toolkit 0.3.0 writes `"@extension-foundation/core": "0.2.0"` and
   `"@extension-foundation/host": "0.2.0"`; `host@0.2.0` is not on npm, so
   `npm install` fails with `ETARGET`. Fixed on `main` after the release (the
   template now reads the kit's own version); it needs the next version to reach
   authors.
2. **The consumer guide never installs TypeScript beside the kit.** With only
   `core`, `host` and `kit` installed, the first `extension-kit check` answers
   `owner-input-invalid contract.ts: owner type graph requires the verified
   TypeScript 7.0.2 toolchain` (fix text: "install the exact public owner
   contracts and retry"). The real cause is a missing `typescript@7.0.2` in the
   project that holds the kit, not in the plugin folder. Fixed in the consumer
   guide in this change.
3. **The documented install can fail on an unrelated optional peer.**
   `@extension-foundation/host@0.3.0` → `@get-modular/effect@0.4.0` optional
   peer `@get-modular/conformance@^0.7.0` resolves to `0.7.1`, published with
   `workspace:^` dependencies; npm stops with `EUNSUPPORTEDPROTOCOL`. Authors
   worked around it with `--legacy-peer-deps` or an `overrides` pin to `0.7.0`.
   This belongs to the owner of `@get-modular/conformance`.
4. **A need declared on an operation is not simulated by `try`
   `permissions: "yes"`.** The kit guide promises that automatic simulation
   covers "applicable declared needs". With `defineOperation(..., { uses })`
   the step is `denied` with a `questions` entry and no grant; only needs on the
   contribution that targets the called operation are approved. The core type
   forbids declaring the same need on both, so the only working pattern in the
   trial is a need on the `handle`/`check` contribution. Needs on an operation do
   work in the Host application (both authors observed the question and the
   consent there).
5. **Relative paths of `try`.** `--plan try.json` and `--with ../base/plugin.tgz`
   are resolved against the plugin folder, not the current directory; from the
   consumer root they fail with `plan-invalid` / `not-found` at the trial. Not
   documented. The kit README example uses `./my-plugin` with `--plan try.json`
   from that project root.
6. **Contribution and definition identities.** Contribution ids are
   `<plugin id>/<local id>` and must be unique across contributions **and**
   definitions; a definition must be exported from `contract.ts` or `state.ts`
   (`not-exported` otherwise). Neither guide states the rule; four of author A's
   five correction rounds in task 1 were this rule.
7. **Extending a tab needs an owner `Item`.** The kit guide's example calls
   `overviewTab.change(...)`. A contract generated from `definePoint` exports a
   `Place` that has only `add`; an extension can change the tab only when the
   owner also exports an `Item` and adds it by that object (so the contribution
   id is the item id). An item the extension defines itself is never placed.
8. **Replacing a contract at the same identity.** `extension-kit use` with
   changed bytes at the same version answers `contract-conflict`; deleting the
   old `contracts/` copy is the "explicit resolution" the guide implies. After
   that `npm install` does not refresh `node_modules/@acme/*`; both authors had
   to remove the installed copy and lockfile.
9. **The Host guide has no worked application example.** Neither the
   `openHost` + `PluginFiles` + `Capabilities` shape, nor a preview → install →
   grant → call sequence, is shown; both authors derived it from the installed
   `dist` types and the trial's files adapter. `try` cannot observe
   contributions (tab items), so the "changes its tab" half of task 2 cannot be
   shown without it.
10. **Smaller gaps.** Hand-written `view.tsx` needs `react`, `react-dom` and
    `@types/react` (only `create --place` adds them) and their versions are not
    listed; `unused-need` is reported for a used `host/http.request` need
    (author B); `check`'s step refusal is reported as `failed` in `try`
    (`expect: "failed"`); `--against` was only tried with an absolute path; the
    package `engines` range excludes Node 26.11.1 (npm `EBADENGINE` warnings
    only; Node 26.12.1 is the verified version).

## Documents and compiled samples

The E5 record already listed these as open. Observed here:

- The four author-facing documents exist: the three package `README.md` files
  (shipped in the archives) and the [consumer project guide](../architecture/consumer-project.md).
  The guide's commands do **not** work as written on the published `0.3.0`
  archives (items 1–3 above).
- The guides the E5 card asks for are still missing: "Your first plugin",
  "Add plugins to your application" for the three shapes, permissions explained
  for an author, the refusal-code list and "What this release does not protect
  from". `docs/architecture/changing-stored-data.md` exists but its link to the
  compiled samples is relative to the repository and does not resolve from the
  npm package README that references it.
- Compiled samples exist only as `packages/kit/test/features/authoring/stored-data/{state,many-assignees,schemas}.ts`;
  they are not in the published kit archive, and no CI step compiles the
  consumer guide's commands or any sample of it. `package-conformance.yml` has no
  packed step for `host` or `kit`; their qualification entries in
  [the profile](../../architecture/checks/plugin-qualification/qualification-profile.ts)
  carry no packed step.

## Remaining E7 gates and commands

E7 is the owner's gate and is not started. What remains, with the exact entry
points:

1. **Two independent read-only reviews of the whole Host path** (reviewers who
   did not build or review those parts):
   - A: permissions, pages, secrets, networking, actual isolation profile —
     `packages/host/src/features/{access,grants,questions,rights,capabilities,place-choices,connections,network,settings,permission-summary}`,
     ADR-0024/0025 and `docs/architecture/plugin-platform/{needs-permissions-and-commands,execution-and-isolation}.md`.
   - B: migration, exact publication recovery, revocation, retained work and
     cleanup — `packages/host/src/features/{installations,guarded-states,version-changes,history,root-lifetime,plugin-instance,commands}`
     and `docs/architecture/{changing-stored-data,package-releases}.md`
     ("Retry a release", "After a half-finished publication").
   - Command: clone at the candidate commit
     (`git clone https://github.com/agent-teams-ai/extension-foundation.git ef-review && cd ef-review && git checkout <candidate-sha>`),
     read only, and record the verdict and findings in a qualification record
     linked from this page.
2. **Public Exit evidence on the reviewed candidate**: reconcile Windows,
   macOS, WebKit and the other required jobs
   (`gh run list --repo agent-teams-ai/extension-foundation --branch main --commit <sha> --json name,conclusion,status`),
   attach the archive hashes and the unresolved limitations listed above.
   Packed conformance of `host` and `kit` on three systems with npm, pnpm, Yarn
   and Bun is still absent (`package-conformance.yml` runs `ubuntu-24.04` only
   and has no packed step for them).
3. **Owner decision before merging a version PR**, after GM publishes the
   canonical `@get-modular` cohort: changeset (`pnpm changeset`), version branch
   (`pnpm release:version`), PR, owner decision. The kind-3 failures above need
   `@get-modular/conformance` fixed or pinned first.
4. **Publication and first-plugin run**: only after that decision,
   `gh workflow run npm-release.yml --repo agent-teams-ai/extension-foundation --ref main`,
   then a clean registry install and `extension-kit create → check → pack → try`
   before promotion; recovery instructions are in
   [package releases](../architecture/package-releases.md#after-a-half-finished-publication).
   The current gap is item 1: `create` from a fresh 0.3.0 kit installed manifests
   that do not install until the next version is published.
