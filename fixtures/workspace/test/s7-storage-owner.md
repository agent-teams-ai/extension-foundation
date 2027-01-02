# S7 storage-owner qualification cohort

`s7-storage-owner.test.ts.fixture` is one installed Workspace Host on one private PostgreSQL 19 owner. It does not
re-qualify the whole E1 lifecycle (see `lifecycle-pg.md`); it qualifies the integrated storage owner itself:
the records port, the history port and the ownership fence, on the published Host bytes.

The single test covers, in order:

1. **Writes through the storage seam.** Direct conditional saves: an insert expecting absence succeeds and its
   revision becomes 1; a second insert expecting absence is refused (`{saved:false}`); a save with a stale expected
   revision is refused; a save with the recorded revision advances it to 2; `read` returns the revision and value;
   `list` returns the row in the area range; a removal with a stale revision is refused and a correct one removes the
   row. The history port appends a `started`/`finished` pair and `query` returns both. The Host then writes through
   the same seam: install, a plugin state write and read, manifest/installation/state/archive rows.
2. **Ownership loss, then a late write refused.** A second PostgreSQL owner is refused while the first lives
   (`workspace-test-owner-busy`). An in-flight `pg_sleep` query is terminated through `pg_terminate_backend` while a
   late `storage.save` is queued behind it: the in-flight operation fails, the queued late write is refused, a Host
   call after the loss fails, the second owner is gone, and the closed old owner refuses every later write
   (`workspace-test-owner-lost`).
3. **Recovery on the same PostgreSQL data.** After the loss a successor owner observes the exact `state` and
   `archive` rows of both areas (counts, keys, revisions, values) and can still read the running plugin; after a clean
   close a fresh owner and Host on the same data directory observe the same rows, the reused archive restores the
   previous value through the newer archive's step, and the kept archive is consumed only in its own area.
4. **Two users, two areas.** `org-a` is owned by alice and `org-b` by bob; each installs and writes its own value
   (7 and 11), a cross-area `preview` is refused `not-allowed`, and a keep-removal, reuse or delete in one area never
   changes the rows or the running view of the other.

Inputs of the retained run (Hetzner `workers-fsn1-01`, Linux x86_64, Node v26.11.1, npm 11.20.0,
PostgreSQL 19.0 at `/usr/lib/postgresql/19/bin`):

| Item | SHA-256 |
| --- | --- |
| `@extension-foundation/host` 0.3.0 tarball (npm) | `a9b6ca3dbc6c7dc29269ba694df8215f11ea0b975933abf34d0bf680c0528168` |
| `@extension-foundation/core` 0.3.0 tarball (npm) | `3e29fae42d7837439514d09d26af44d580b11714d06b64960b25328d48b5e6d1` |
| `ivy/counter` 1.0.0 archive | `9b2a5e10d407e39b9532f9f706b0ef94d3d6f55b11926c5859cd5d8a3c514e88` |
| `ivy/counter` 2.0.0 archive | `8392c13529c07bb51a633440293d3e0d3554b1099fe3c2d911828d771bb051b8` |
| test child (`s7-storage-owner.test.ts.fixture`, materialized `s7.test.ts`) | `ab34806b94d03c55829806a2dc9a5e7c0aab0ef912962166729912ef6db0595a` |
| runner (`s7-storage-owner-owner.mjs`) | `f5916fb04aa87d638790c4341ae759f23fc3271ea1e14c6afc50baf7524264c9` |

Run the runner with absolute paths after materializing the app root and input directory:

```sh
EF_PROJECT_POSTGRES_BIN=/absolute/pgsql/bin \
EF_WORKSPACE_JOIN_APP=/absolute/private/workspace-app \
EF_C33_INPUT=/absolute/private/input \
EF_WORKSPACE_S7_LOG=/absolute/private/s7.log \
EF_WORKSPACE_S7_SCRATCH=/absolute/private/scratch \
node /absolute/private/s7-owner.mjs
```

The runner creates a new private `ef-workspace-postgres-…` root and socket, starts PostgreSQL 19.0, writes the
marker, runs the child once, copies the log and stops the cluster only after the child settled and removed its
marker. On failure the root, socket and cluster are retained.

## What was observed

Two independent runs on the same bytes both exit 0 with `pass 1 fail 0` (561 ms and 556 ms test body):

| Step | Observed |
| --- | --- |
| seam writes | `{saved:true,revision:1}`, `{saved:false}` for the conflicting insert, stale save and stale remove; `{saved:true,revision:2}` for the current revision; history 2 lines |
| two areas | `org-a` value 7 `count`, `org-b` value 11 `count`, cross-area preview `not-allowed`, one state row each |
| keep in `org-a` | list empty, 1 state row, 1 archive row, `org-b` still running 1.0.0 with 11 |
| ownership loss | in-flight and queued late write refused (`Connection terminated unexpectedly`), Host call `failed`, second owner `workspace-test-owner-busy` |
| successor | both areas' state and archive rows equal the pre-loss snapshot; old owner write `workspace-test-owner-lost`; `org-b` reads 11 |
| restart + reuse | rows equal the snapshot after a clean close; `org-a` reuse reads `{value:7, format:'amount'}` on 2.0.0; `org-b` stays 1.0.0 with 11; archive consumed only in `org-a` |
| delete in `org-a` | list empty, archive settled to 0, `org-b` state row and view unchanged |

## Not covered here

- kill at every write of the other mutation paths (install, rollback, disable/enable, remove, reuse): only the
  update path is killed at each write in `lifecycle-pg.md`; this cohort covers a precise ownership loss instead;
- the PG CAS publication case with a lost reply (`join-publication.test.ts.fixture`) is a separate retained proof;
- files/secrets ports and a browser page render are not part of this qualification;
- the run used the published 0.3.0 Host bytes. The Host changes between `5b454305` (0.3.0) and the current main
  `c85b1337` (`packages/host/src`, `packages/core/src`) touch connection open options, DOM spots/windows, the
  newer-version report and error contracts, not the storage/history code qualified here.
