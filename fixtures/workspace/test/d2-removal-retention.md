# Installed removal, archive, retention and same-ID reinstall matrix (D2)

`d2-removal-retention.test.ts.fixture` is one installed Workspace Host on one private PostgreSQL 19 owner, with
`removal-retention-owner.mjs` as the runner. It reuses the E1 lifecycle cohort (`lifecycle.test.ts.fixture`,
`lifecycle-owner.mjs`) and the same three `ivy` archives; it does not build a new app or a new plugin.

The child opens two independent areas with two separate owner persons: `org-a` belongs to `alice` and `org-b` to
`bob` (a `Rights` that answers per area), so every refusal and every row count is observed for one area and one user
at a time. It reads the Host list and the raw `state`, `archive`, `manifest` and `installation` rows through the same
storage owner between steps.

## Observed on published 0.3.0 bytes

The run used the published npm packages, not a repository build:

| Item | SHA-256 / value |
| --- | --- |
| `@extension-foundation/host` 0.3.0 tarball | `a9b6ca3dbc6c7dc29269ba694df8215f11ea0b975933abf34d0bf680c0528168` |
| `@extension-foundation/core` 0.3.0 tarball | `3e29fae42d7837439514d09d26af44d580b11714d06b64960b25328d48b5e6d1` |
| `ivy/counter` 1.0.0 archive | `9b2a5e10d407e39b9532f9f706b0ef94d3d6f55b11926c5859cd5d8a3c514e88` |
| `ivy/counter` 2.0.0 archive | `8392c13529c07bb51a633440293d3e0d3554b1099fe3c2d911828d771bb051b8` |
| test child `d2-removal-retention.test.ts.fixture` | `8d576113fe0d7970829fc378d5d4a798f7a5f3aa4d7572da031e440c22d3f73d` |
| runner `removal-retention-owner.mjs` | `57187ad3c363eb368e9c57c1daaa233555ef2362e28cc0f74dead1d1e27b85f2` |
| run log | `e29ebf66d999148daed2d9a7707ffcd8291934abd12d8e18d4ef0e37ef966848` |

Node v26.11.1, PostgreSQL 19.0, one synthetic Workspace app installed with `npm install` from the npm registry.

| Step | Expected | Observed |
| --- | --- | --- |
| install 1.0.0 in `org-a` as alice, write 7 | running, count 7 | `{value:7, format:'count'}`; 1 state row, 1 manifest row, 0 archive rows |
| `previewRemoval`; non-owner bob | keep and delete offered, `ordinary-data` kept; bob refused | `keep`+`delete`, `keeps: ['ordinary-data']`; `previewRemoval` and `remove` = `not-allowed`, list and state unchanged |
| remove **keep** | list empty, call unavailable, state and one archive stay without expiry | 1 state row kept, 1 archive row: `expiresAt` absent, `deleting` absent, `removedAt` set, manifest still 1; call not done |
| reinstall of the same ID over kept data | only `reuse` offered, fresh refused, reuse restores 7 | `preview.reuse.version = 1.0.0`, `choices = ['reuse']`; `install('fresh')` = `review-mismatch`; `install('reuse')` = `selected`, read `7`; archive consumed (0 archive rows); 2 state rows (the kept set and the new set carrying `madeFrom`) |
| remove **delete** | list empty, call unavailable, archive and active state gone | archive cleanup settled to 0 rows; active state row removed, the older reused set (1 row) stayed; manifest 1; selection record 1; call not done |
| reinstall after delete | only `fresh` offered, default state | `reuse` undefined, `choices = ['fresh']`, read `{value:0, format:'count'}` |
| keep again with 13; two areas independent | org-a rows unchanged by org-b; bob refused in org-a, alice in org-b | org-a state 2 / archive 1 before and after org-b remove-keep; org-b state 1 / archive 1; both cross-area calls `not-allowed` |
| restart (new Host on the same PostgreSQL data) | both retained archives survive; reuse migrates its own data | org-a reuse of 2.0.0 reads `{value:13, format:'amount'}`, org-b reads `{value:11, format:'amount'}`, neither sees the other; both archives consumed (0 rows) |
| delete in `org-a` after restart | only org-a is touched | org-a archive 0, list empty; org-b still running 2.0.0 with 11; org-a retains 2 old state sets and 2 manifests |

## Observations kept as open

- Delete-mode removal removes the active lifetime's state, archive and (when no row names them) manifests, but a state
  set retained from an earlier reuse (`madeFrom`) is left in the `state` table across the delete and across a restart.
  It is not visible to any installation and no archive references it; whether maintenance (`keepOnly`) should collect
  it is an owner question.
- `remove` answers `status: 'removed'` before deletion settles; a reader that polls raw rows sees the archive for a
  short moment. The fixture waits for settlement before checking the rows.

## Run

Materialize `d2-removal-retention.test.ts.fixture` as `d2.test.ts` in the installed app root (next to `workspace/`
and node_modules containing `@extension-foundation/host` 0.3.0) and run the runner with absolute paths:

```sh
EF_PROJECT_POSTGRES_BIN=/absolute/pgsql19/bin \
EF_WORKSPACE_JOIN_APP=/absolute/private/workspace-app \
EF_C33_INPUT=/absolute/private/input \
EF_WORKSPACE_RETENTION_LOG=/absolute/private/retention.log \
EF_WORKSPACE_RETENTION_SCRATCH=/absolute/private/scratch \
node /absolute/private/removal-retention-owner.mjs
```

The runner needs the same `owner-ivy/plugin-counter/v-1.0.0/plugin.tgz` and `v-2.0.0/plugin.tgz` input layout as the
E1 lifecycle cohort and retains the root, socket and cluster on an unsettled run.
