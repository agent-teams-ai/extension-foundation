# Installed Workspace PostgreSQL lifecycle cohort

`lifecycle.test.ts.fixture` is one installed Workspace Host on one private PostgreSQL 19 owner. It runs the whole
lifecycle once in a single area: install → update (with a real state step) → rollback → disable/enable → remove with
`keep` → reuse the removed plugin ID with its kept data. Every step reads the Host list and the raw `state`/`archive`
rows through the same storage owner, and the refusal paths are observed on the same cohort:

- a person without `host/manage` is refused `preview`, `install`, `update`, `disable` and `previewRemoval` (`not-allowed`);
- a direct person call of a plugin-owned operation is **not** asked of application rights (`rightsStep` applies to
  capabilities), so a non-member read succeeds — recorded as an observed boundary, not a refusal;
- a second PostgreSQL owner fails with `workspace-test-owner-busy`;
- an in-flight storage write is interrupted by terminating the owning session: it is refused, the queued late write is
  refused, a Host call after the loss fails, and a successor owner observes exactly the pre-loss state and refuses a
  write through the closed old owner (`workspace-test-owner-lost`).

Inputs of the retained run (Node 26.12.1, PostgreSQL 19.0, installed candidate app):

| Item | SHA-256 |
| --- | --- |
| Host archive (`ef-host.tgz`) | `be03c4b5cf250f68a765e931fe8cacee64154d9a6661d8f08fe8c2cab8b69a6d` |
| Core archive (`ef-core.tgz`) | `a99fbe08eeb56fd74955dd6f4d5a7308173f94b0b7d5ca4f18485128bf9f7114` |
| Workspace app lock | `3c60e042cbeed5a770bae85208035872888bd3a8160ff4497f3f8d8abf259a02` |
| `ivy/counter` 1.0.0 archive | `9b2a5e10d407e39b9532f9f706b0ef94d3d6f55b11926c5859cd5d8a3c514e88` |
| `ivy/counter` 2.0.0 archive | `8392c13529c07bb51a633440293d3e0d3554b1099fe3c2d911828d771bb051b8` |
| lifecycle test child | see the commit |
| lifecycle runner | see the commit |

The two archives were packed with the installed Kit 0.2.0 CLI from the repository `fixtures/plugins/ivy-counter-v1`
(id `ivy/counter`, version 1.0.0, state `count`) and `ivy-counter-v2` (version 2.0.0, state `amount` with a `count →
amount` step), plugin digests `sha256:20b52a5eee1cd9036a517a75bbda99bb4ca81a2ba5471e319bc273aa6b7975cc` and
`sha256:e7763182023aa6b2f9c42f33fd58de1ece15cb5c28815d4d3245da24392ac041`.

Run the runner with absolute paths after materializing the app root and input directory:

```sh
EF_PROJECT_POSTGRES_BIN=/absolute/pgsql/bin \
EF_WORKSPACE_JOIN_APP=/absolute/private/workspace-app \
EF_C33_INPUT=/absolute/private/input \
EF_WORKSPACE_LIFECYCLE_LOG=/absolute/private/lifecycle.log \
EF_WORKSPACE_LIFECYCLE_SCRATCH=/absolute/private/scratch \
node /absolute/private/lifecycle-owner.mjs
```

The child materializes as `lifecycle.test.ts` in the app root and `lifecycle-owner.mjs` is the runner. The runner
creates a new `ef-workspace-postgres-…` root and a private `/tmp/ef-pg-…` socket, starts PostgreSQL 19.0 with
`initdb`/`pg_ctl`, writes the marker, and stops the cluster only after the child settled and removed its marker. On
failure the root, socket and cluster are retained.

## What the retained run observed

| Step | Observed |
| --- | --- |
| install | one running `ivy/counter` 1.0.0, `write 7` → `read {value:7, format:'count'}` |
| guest | `preview`/`install`/`update`/`disable`/`previewRemoval` = `not-allowed`; list and state unchanged; guest direct read = `done` (observed boundary) |
| update to 2.0.0 | running 2.0.0, `read {value:7, format:'amount'}` (the step converted `count → amount`) |
| rollback | `before-update`, version 1.0.0, `read {value:7, format:'count'}` |
| disable / enable | `disabled` → call `unavailable`; then running and `count` again |
| remove `keep` | `list` empty, call `unavailable`, both state records and one archive kept |
| reuse `reuse` | preview offered the kept 1.0.0 archive; install 2.0.0 selected, `read {value:7, format:'amount'}` |
| second owner | `workspace-test-owner-busy` |
| ownership loss | in-flight write refused (`Connection terminated unexpectedly`), next Host call `failed`, successor state equals the pre-loss snapshot, old owner write `workspace-test-owner-lost` |

## Not covered by this cohort

- kill at every write path (only the in-flight write and one post-loss call were exercised; the Host close itself
  completed complete+settled after the loss);
- the Hana two-user keep/reuse proof is a separate retained result and was not repeated here;
- no DOM/browser rendering, settings/secrets UI, or questions flow;
- the direct operation call of a non-member is allowed by the Host's `rightsStep` (capability-only) boundary.
