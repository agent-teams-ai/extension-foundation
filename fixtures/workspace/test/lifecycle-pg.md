# Installed Workspace PostgreSQL lifecycle cohort

`lifecycle.test.ts.fixture` is one installed Workspace Host on one private PostgreSQL 19 owner. It runs the whole
lifecycle once in a single area: install → update (with a real state step) → rollback → disable/enable → remove with
`keep` → reuse the removed plugin ID with its kept data. Every step reads the Host list and the raw `state`/`archive`
rows through the same storage owner, and the refusal paths are observed on the same cohort:

- a person without `host/manage` is refused `preview`, `install`, `update`, `disable` and `previewRemoval` (`not-allowed`);
- a direct person call of a plugin-owned operation **without** an object field is not asked of application rights
  (`rightsStep` applies to capabilities and object-bearing operations), so a non-member read there succeeds — recorded
  as an observed boundary, not a refusal; an operation **with** an object field (`ivy/obj/read`) is asked of
  application rights and is refused `denied` for a non-member (the fixed gate of Host #180 94d43b2d);
- a second PostgreSQL owner fails with `workspace-test-owner-busy`;
- an in-flight storage write is interrupted by terminating the owning session: it is refused, the queued late write is
  refused, a Host call after the loss fails, and a successor owner observes exactly the pre-loss state and refuses a
  write through the closed old owner (`workspace-test-owner-lost`);
- the update to 2.0.0 is killed at every one of its 22 storage writes in a fresh area each: every kill yields either
  the whole old selection (1.0.0) or the whole new selection (2.0.0) with matching data, never a mixed state, and the
  operation is `done` in every case.

The run ends with `setTimeout(() => process.exit(0), 250).unref()` after its marker is removed: a Host abandoned by an
injected crash can keep a handle alive, and this single TEST child must still exit 0 once every assertion passed.

Inputs of the retained run (Node 26.12.1, PostgreSQL 19.0, installed candidate app):

| Item | SHA-256 |
| --- | --- |
| Host archive (`ef-host.tgz`, candidate #180 94d43b2d) | `a1e430abad62c3c3b92b368ddf32e5648de93e72696f0f466b07b8b686255231` |
| Core archive (`ef-core.tgz`) | `a99fbe08eeb56fd74955dd6f4d5a7308173f94b0b7d5ca4f18485128bf9f7114` |
| Workspace app lock | `d9dfc3f257dbdda6dfda856190554df214412c95ba72489371111c48bd292ae5` |
| `ivy/counter` 1.0.0 archive | `9b2a5e10d407e39b9532f9f706b0ef94d3d6f55b11926c5859cd5d8a3c514e88` |
| `ivy/counter` 2.0.0 archive | `8392c13529c07bb51a633440293d3e0d3554b1099fe3c2d911828d771bb051b8` |
| `ivy/obj` 1.0.0 archive | `58f64e8f8fdd6ef2a649456b5d5627f02502e7509210f8681c790016812fded9` |
| lifecycle test child | see the commit |
| lifecycle runner | see the commit |

The earlier first-slice cohort ran on Host archive `be03c4b5cf250f68a765e931fe8cacee64154d9a6661d8f08fe8c2cab8b69a6d`
with Workspace app lock `3c60e042cbeed5a770bae85208035872888bd3a8160ff4497f3f8d8abf259a02`; every step above
except the operation-rights gate and the kill loop was observed there, and the whole table was re-observed on the
candidate archive above.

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
| operation-rights gate | `ivy/obj/read {noteId:'n7'}`: admin `ok:n7`, non-member `denied`, object plugin removed and list = 1 |
| kill at each update write | 22 kills, one fresh area each: kills 1–5 `host:storage-failed` → 1.0.0, 6–13 `status:refused` → 1.0.0, 14–18 `status:pending` → 1.0.0, 19–22 `status:selected` → 2.0.0; data matches the selected version and the operation is `done` in all 22 |

## Not covered by this cohort

- kill at the other write paths (install, rollback, disable/enable, remove, reuse) — only the update path is killed at
  every write;
- the Hana two-user keep/reuse proof is a separate retained result and was not repeated here;
- no DOM/browser rendering, settings/secrets UI, or questions flow;
- the direct operation call of a non-member **without** an object field is allowed by the Host's `rightsStep`
  (capability and object-only) boundary.
