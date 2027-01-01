# Synthetic paired History TEST inputs

This is a narrowly scoped TEST witness, not a production adapter or an E1/MikroORM qualification. It runs the same installed Bob History archive in independently owned Notes and Workspace processes. The supervisor checks real Bob actions, independent task snapshots, Workspace write denial while Notes remains active, logical Notes disable and a settled Host close, followed by another Workspace history read and action. Both UIs use JSDOM. Physical disable cleanup while the Notes Host remains open is not asserted.

The source is preserved here as templates because the two clean-install applications and their owner packages are external prerequisites, not repository workspace packages. The exact successful pre-existing materializations and worker receipt are recorded in `ef-workspace-join-6d19/README.md` in the shared EF artifacts. Do not treat a new checkout or a matching version string as proof that those installed bytes match.

Required inputs:

- Node 26.12.1 and pnpm 11.20.0; a private TEST PostgreSQL 19.0 binary prefix and disposable private socket/data roots. No shared or production database.
- The exact C3.3 installed Host/Core and SDK archives, Bob plugin SHA-256 `d808924ee5c3af8d5a70acdc40317a9da11948aa79cb709eeaed42ee0b14b750`, Acme plugin `0f86a8a2eb5777dd639269ee424e9701d2a54ff183e14268789fe6e9dbcc8453`, and independently verified GM 810 Projects/assembly source tree `843bf1abc95b910b0ae4186ab3e0aeeba2f8c1ab`. Verify installation bytes against the named archives and GM blobs before using them.
- A separate installed synthetic Notes app with its actual `openApplication`/`testProject` and `borrow` support, lock SHA-256 `51f7eae78f293ff55c51ba6c9009bd2aca4d0851ac16bbd143be6b01fda9574d`; materialize `../../notes/e2e/p43-notes-owner.ts.template` as its `p43-notes-owner.ts`. Template SHA-256 `35c1a2d9b1e376095e68b39aa4b4ca79b670897a99ccc50cda56754cb26e7b8d`.
- A separate installed synthetic Workspace app with lock SHA-256 `8834228d38e18557f10e7c88190ce2cff93e8871c90cf2fef0258722bad5d2f8`, GM source and the tested `contracts.ts` SHA-256 `81255e7fc109cab36f722b18d63a6be0c1e7a6ccd507da1e8429289ad40e2555`. Materialize `paired-child.ts.fixture` as `paired-child.ts`, the repository `tests/qualification/artifact/workspace-paired-channel.ts` as `paired-channel.ts`, and the reviewed `fixtures/workspace/src` application/data/policy/storage/verified-loader files as `workspace/`. The separate outer owner is `tests/qualification/artifact/workspace-paired-owner.ts`, beside its channel and existing `project-postgres.ts` helper. Do not reuse a Notes database or share an owner.

Pin the paired supervisor template SHA-256 `d219737f6cc43537a0e26a984ecdbf5a75f868e3b71d7eceb2d6ae2abc48ec0a`, Workspace child `a7923f46a2521c4bf53d10e43c57017c2bf57daa33da5bd56add88ea9826d1cc`, channel `dba0fb9d2390e35b299d69222103c67b1ae9060d3d5c6ebe30acd7e25ce50a8d`, storage `aba5c4714828dbb48bc5bb6bdc4313bd07059212f9ae4760abd3da15cd857392`, and outer owner `88bdb65f364ad05c29b950cf093bb9adda76cebca1f8705626de9d699dbcbd86`. Preserve exact copies and compare SHA-256 before execution. The runner creates recovery handles and never kills an uncertain owner; retain its private scratch on failure.

With those inputs already materialized and checked, create a new private `P43_SCRATCH_PARENT`, then invoke the copied supervisor using Node with `P43_TEST_ONLY=1`, absolute `P43_BOB_ARCHIVE`, `P43_NOTES_SCRIPT`, `P43_WORKSPACE_SCRIPT`, their exact `P43_NOTES_SCRIPT_SHA256` and `P43_WORKSPACE_SCRIPT_SHA256`, absolute `EF_C33_INPUT`, `EF_PROJECT_POSTGRES_BIN`, and `EF_WORKSPACE_JOIN_APP`. The existing receipt contains the exact worker-local command and runtime result.

The prepare-only command `P43_PARENT=/absolute/private-parent P43_GM=/absolute/gm-checkout sh fixtures/workspace/test/p43-prepare.sh` creates fresh `notes-app` and `workspace-app` directories. Before invoking it, provide the pinned archives in a private `input/`, a populated private offline `store/`, and private `tmp/`, `cache/npm/` and `cache/xdg/` directories, each owned by the invoking user with mode 0700. The parent must also be canonical and mode 0700. The script verifies exact source and archive pins, installs without lifecycle scripts, compares each installed local archive to its input and verifies the packaged Linux x64 SQLite prebuild. It does not run either Host or provision PostgreSQL. The source checkout must retain commit 457f4419a07c66b1be5f975bdc6eb132b597b081; the pinned GM checkout and reviewed external archives remain necessary. A single prepare-only Linux run passed; the new prepared directories were not used for the earlier pair, so that pair is not a fresh-install rerun. GM project-domain PostgreSQL/MikroORM ownership remains separate.

After preparation, the following is the explicit runtime step. Set `P43_REPO` to this checkout, `P43_PARENT` to the prepared private parent, and `EF_PROJECT_POSTGRES_BIN` to the verified disposable PostgreSQL binary directory. It never reuses an existing run directory:

```sh
mkdir -m 700 "$P43_PARENT/pair-runs"
export P43_TEST_ONLY=1 P43_SCRATCH_PARENT="$P43_PARENT/pair-runs"
export P43_BOB_ARCHIVE="$P43_PARENT/input/bob.plugin.tgz"
export P43_NOTES_SCRIPT="$P43_PARENT/notes-app/p43-notes-owner.ts"
export P43_NOTES_SCRIPT_SHA256=35c1a2d9b1e376095e68b39aa4b4ca79b670897a99ccc50cda56754cb26e7b8d
export P43_WORKSPACE_SCRIPT="$P43_REPO/tests/qualification/artifact/workspace-paired-owner.ts"
export P43_WORKSPACE_SCRIPT_SHA256=88bdb65f364ad05c29b950cf093bb9adda76cebca1f8705626de9d699dbcbd86
export EF_C33_INPUT="$P43_PARENT/input" EF_WORKSPACE_JOIN_APP="$P43_PARENT/workspace-app"
node "$P43_PARENT/p43-supervisor.mjs"
```

The supervisor retains private handles and data when settlement is uncertain. The caller must preserve and investigate that output instead of killing or reusing its owners. The prepare and explicit runtime steps share the same reviewed inputs; the preceding successful staged run and the independent prepare-only run remain separate evidence until that sequence is actually executed.

## Optional Host 93e TEST cohort

The default inputs above remain unchanged. To prepare the separate nested-carrier TEST cohort, supply Host archive SHA-256 `93e02cc9e9c106f5b80424faa670b48eb3aa44afc53ef66756729c4866030d55` as `input/ef-host.tgz` and set `P43_HOST93E=1` on the prepare command. The script checks the exact opt-in patch, reconstructs and verifies the derived Notes lock SHA-256 `5b12ed142c64bdfcede785e560dd7ffe720f51aec82a8f3a2348a966618bc6d0` and Workspace lock `49d37dd8fde2d745b43468358838d11e83d9763aeb93b5a16017b947bd1fe09c`, and verifies that the patched Workspace child is `11ef20f1dca930c3335bfa8e57ff175a4f00342ba3d00d935aacdb949acfaa84`. The publication option cannot be combined with this cohort. The ordinary runtime command above applies after preparation, using this same checkout for the Workspace owner and both checked `tests/fixtures/packaged-artifact/*-kit-profile.ts` imports.

One prior staged 93e pair completed the supervisor assertions, using Host source `e2eb683f1e6b7d624e85d62bb0a02c282113a3d2`, Core `a99fbe08eeb56fd74955dd6f4d5a7308173f94b0b7d5ca4f18485128bf9f7114`, and the Bob, Acme, GM and other inputs specified above. Its supervisor output SHA-256 is `4de1e2a9463b08cdae2bca491d65a7674f9d8a54bb931af22e83988a9c548a25`; its receipt SHA-256 is `cd647211159b250c74d6a6589ac3c7f880858118439c9993e01cd4981762bb8e`. Raw evidence is retained at `/Volumes/Transcend/ef-p43-93e-evidence/`. This was a JSDOM, two-process witness: it does not establish Carol, browser delivery, process reopen, or physical cleanup after disable. The opt-in preparation and runtime recipe has not itself been rerun end to end. An earlier staged attempt failed before Workspace acquisition because two imports were missing; the successful retry included the checked exact files.
