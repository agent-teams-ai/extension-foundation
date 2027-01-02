# Worker, protocol and owner-contract refused witnesses (E2/E3)

Synthetic TEST witness for the worker and refusal surface of Extension Foundation, run from
packed archives on the published `@extension-foundation/*@0.3.0` bytes (main `9993c5b5`).
It is not a hostile-code containment proof: the plugin executes in the same Node process as
the synthetic application, with the application's own filesystem, network and process access.

## What this directory holds

| Path | Template for |
| --- | --- |
| `worker/` | the headless worker plugin: `schedule` (`1m`), `defineEvent`, a held operation, an object-scoped operation, a read-only status operation |
| `app-contract/` | owner contract package `@worker/app-contract` for `app/demo.read` with `{ name }` output |
| `app-contract-v2/` | owner contract package `@worker/app-contract-v2` for the same capability ID with `{ title }` output |
| `reader-bad/`, `reader-ok/` | plugins requiring `app/demo.read` from the incompatible and the compatible contract package |
| `app/witness.mjs` | installed runtime witness executed by the headless application |
| `run.sh` | fresh prepare -> Kit `check`/`pack` -> install from archives -> provenance -> witness |

All files carry a `.template` suffix so the ordinary Notes test glob and the source-dependency
check do not pick them up.

## Materialize and run

```sh
mkdir /tmp/olda52-e2-scratch
EF_WORKER_SCRATCH=/tmp/olda52-e2-scratch \
EF_WORKER_FIXTURE=$PWD/fixtures/worker \
sh fixtures/worker/run.sh.template > /tmp/olda52-e2-scratch.log 2>&1
```

The run needs Node 26.12.1 or newer in the 26 line (the Kit toolchain check requires the
verified TypeScript 7.0.2 toolchain) and reaches the npm registry once. It writes
`receipt.json`, `witness.log`, `provenance/provenance.json` and the three packed archives
under the scratch directory. The witness waits about 60 seconds for the first `1m` schedule
tick, so allow about two minutes for the complete run.

## Observed on the published 0.3.0 bytes (2027-01-02)

Worker application: `@extension-foundation/core@0.3.0`, `@extension-foundation/host@0.3.0`,
`typebox@1.4.12`; `node_modules` contains no `react`, no `react-dom`, no `@extension-foundation/kit`
and the application has no `.tsx` page source.

| Step | Expected | Observed |
| --- | --- | --- |
| fresh authoring | `extension-kit create`/`check --trust-project`/`pack --trust-project` succeed | `ok` for all three plugins, one `plugin.tgz` each |
| install from archive (preview) | no problems; `acme/worker` preview permissions list a `background` schedule and the three operations | observed |
| `defineEvent` | event observed by the worker | `seen` goes `0 -> 1` |
| scoped object operation | owner allowed; outsider refused | owner `ticket t1`; outsider `denied` |
| `rights.background` | application decides the subject | asked once; service `{ kind: "service", id: "acme-worker-service", for: "ann" }`; `may` allows only `acme/worker/tick` |
| scheduled work | one real tick | `ticks 0 -> 1` after 58-60 s |
| held operation | first close is incomplete | `close-1` `complete:false settled:false debts:[{kind:"root-still-running",area:"worker-area",pending:4}]` |
| held call outcome | cancelled by the closing Host, no caller abort | `{ ok:false, code:"cancelled" }` |
| clean close | second close is clean | `close-2` `complete:true settled:true debts:[]` |
| incompatible owner contract | preview `missing: [{id:"app/demo.read", reason:"incompatible"}]`; plugin stays `running`; call refused; zero effects | refused `denied`; `app/demo.read` calls `0` |
| positive control | compatible plugin with the same grant succeeds and increments the same counter | `Project d1`; calls `1` |
| installed provenance | registry integrity equals the downloaded tarball; every installed file equals its archive entry | core: integrity matches, 220/220 files equal; host: integrity matches, 2338/2338 files equal |

Connection protocol (`area.connect` + closed message envelope):

| Step | Observed |
| --- | --- |
| ask before `hello` | `refused {id:0, code:"bad-message"}`, session closed |
| `hello {format:2}` | `refused-format {format:1}`, session closed, later frames ignored |
| `hello` with an unknown field | `refused {id:0, code:"bad-message"}` |
| `watch` with an unknown field | `bad-message` |
| reusing an ask/watch id | `bad-message` |
| unknown ask command | `bad-message` |
| owner `history` / owner `plugins` watch | `answer` / `value` |
| outsider `history` | `refused {code:"not-allowed"}` |

## What remains pending against the E2/E3 cards

- **Old client with a new server.** No earlier published Host archive exists (only
  `0.0.0-stage` and `0.3.0`), so the same-format/previous-archive pair cannot be built from a
  released version. The present protocol is a closed envelope: an unknown field is refused as
  `bad-message`, not ignored, and the format mismatch is `refused-format`. The client exposes
  `status: "refused-format"`; no page in this repository renders a "reload" prompt for it.
- **Offline Notes.** Not run here. The notes fixture's installed application and its `newer`
  update path were not exercised with sockets denied.
- **`/vue` route.** No `/vue` page exists in this repository; it belongs to the synthetic
  `fixtures/site` that is not built on these bytes.
- **Hostile-code containment (E3).** Refusals above are authorization and contract refusals,
  not isolation of arbitrary code; the worker and reader plugins share the application process.
  A violation of filesystem, network, memory or loop limits is not tested here and must not be
  inferred from this table.

## Recorded run

Run on `workers-fsn1-01` at `/srv/workers/adhoc/iliya/olda52-e2-20270102-d31149`
with Node 26.12.1, `EF_WORKER_SCRATCH=$SCRATCH/run`, exit 0. Files with SHA-256:

- `receipt.json` `aa55f41644ae1c5381d81912f105ebbae03660e25ab61238348a90e0240d553a`
- `witness.log` `2c1aba526147af030293a1e67d68bbbef009d7c160536e5d35ea6310f36cc9f6`
- `provenance/provenance.json` `9c505dfaa4b5b9e6dbe37ce1aa8500926629b7686ba4990e31eb939439067783`
- packed archives: `worker.tgz` `41e26e8d768e9b2e98f3c2b363e2e8947a410d770612a32b8403523b01f479f8`,
  `reader-bad.tgz` `e8d85b994c22cd2d76c18aa27c0d642468f364ac6a7203f8046674f621ce5fdb`,
  `reader-ok.tgz` `73f84dbad23293b995826e85892ac4fe9a45e7320e48a9ef673356b24d85b0ec`.

Published archives: `core-0.3.0.tgz` `3e29fae42d7837439514d09d26af44d580b11714d06b64960b25328d48b5e6d1`
(220 files), `host-0.3.0.tgz` `a9b6ca3dbc6c7dc29269ba694df8215f11ea0b975933abf34d0bf680c0528168` (2338 files);
both registry integrity values matched the downloaded bytes and the installed tree.
