# Child lease before parent connection — installed ordering TEST

Observed on Linux (Hetzner, Firefox 1572 / Playwright 1.65.1) on 2027-01-01:
`node --test p42-ordering.test.ts` exited 0 with 1/1. The test opens two
independent Bob placements on one Notes Host, holds the real Carol
`AssetLease.close()` of the first placement behind a TEST barrier, closes the
parent connection twice, and requires the observed order:

```
child-lease-start -> child-lease-settled -> parent-connection-settled
```

Sources in this directory:

- `p42-ordering.test.ts.template` SHA-256 `d251ac4d7c1192ad5ea677fba8788017afb0baece954cc760fbe71e94d96fe67`
- `p42-ordering.patch` SHA-256 `f493a5cd8b6357518c3c4fd46dddbc3d8f42401ef19df1d1242731dea85d060b`

`p42-ordering.patch` only applies to the shared-runner successor server
`dacfce0817ac9eb30ee2293594c1e355acb958e1490d1fb38b18cb44e0d6c6d2` and browser
`60efd4bbda794de76ff3b8e4494f62aa95cc43a5c8031547738953599475d0b0` produced by
`fixtures/notes/e2e/p42-shared-runner/p42-reconstitute.py`. Applied to those
bytes it yields `e2e/p42-server.ts` `f1008de141ad98b12c306788796929d4fa6e43c2fa25407b6e8bd2cbe23f0b78`
(only the TEST-only `onParentSettled` observation is added) and
`e2e/p42-browser.tsx` `643566d2c8481f76228c8b8aa853f98e5e0d73842fd18e2b65d7097597f874b9`
(the already-mounted Bob context is captured for the sibling `readHistory`
call). A Host `Connection.close` is observed, never modified. The patch does
not apply to the older `p42-installed-witness` templates directly.

## Materialization used for the recorded run

1. Fresh scratch directory owned by the invoker; copy the C3 TEST app shell
   (`src/`, `gm/`, `desktop/`, `package.json`) and the app-owned `e2e/` helpers
   (`asset-owner.ts`, `c33-electron-wiring.ts`, `desktop-*.ts`) from the
   installed P4.1 app; link the previously verified `node_modules` closure and
   the `input/` cohort (`acme`, `bob`, `carol` archives plus EF Host 93e).
2. Run `python3 p42-reconstitute.py <p42-installed-witness> <app>`.
3. `cd <app> && patch -p1 < p42-ordering.patch`; verify the two hashes above.
4. Copy `p42-ordering.test.ts.template` to `<app>/p42-ordering.test.ts`; verify
   its hash.

## Recorded command

```sh
cd /srv/workers/adhoc/iliya/ef-p42-diagnostic.kiItOap4/app
EF_P41_APP=$PWD EF_P41_INPUT=../input TMPDIR=../tmp \
PLAYWRIGHT_BROWSERS_PATH=/srv/workers/adhoc/iliya/ef-p41-browser.BbzeztyF/browsers \
EF_KIT_BROWSER=firefox \
/home/iliya/plugins-impl/i1/tools/node/bin/node --test p42-ordering.test.ts
```

Node v26.12.1. Exit 0, `✔ real child lease settles before its parent
connection while sibling works (7930.848878ms)`, 1/1.
Run log `/srv/workers/adhoc/iliya/ef-p42-diagnostic.kiItOap4/run2.log` SHA-256
`bca26d0baf4d7e6dd5a278c1e44ef278b75fed845d61440dab615b3cb54ef514`
(`run2.exit` = 0).

## What the run observed

Before the barrier was lifted (asserted, not inferred):

- two independent Bob connections were live (`connection-ready` twice) and the
  second Bob's child stayed current (`childCurrent(0) === true`);
- two real 79-byte Carol reads appeared in `notes-i8b-read`
  (`sha256:16993949c6d7360e2e6bec98320c0ba2cc4cebcad271e1bf48f4ef2341c0d860`,
  reserved 5 243 038 each); the first transport's framed delivery was held with
  its asset writer refused (`p42-child-asset-unavailable`, `asset-writer-failed`)
  so the delivery stayed un-retired;
- `transport.close()` called twice returned the same promise; the first Bob
  child lost host currency immediately (`nativeCurrent(0) === false`),
  `events` was exactly `['child-lease-start']` and `transport.close()` had not
  settled;
- the sibling Bob performed a real `projects.readHistory` during the hold
  (`kind: 'found'`, `projectId: 'P7'`, Маяк → Парус) - the access path is
  independent of the closing placement (`gmReads` = 3 after the run).

After releasing the barrier:

- the real `AssetLease.close()` completed once (`child-lease-settled`), then the
  real parent `Connection.close()` fulfilled (`parent-connection-settled`) and
  only then did the transport close settle;
- the sibling Bob's child remained current, its Carol frame stayed visible and
  the view text `Risk of latest` was still present;
- final counters: `retainedCopies()` `[0]`/`[0]`, every custody snapshot
  `{closed: true, reservedBytes: 0, reservations: 0}`, both asset owners
  `{active: 0, bytes: 0}`, Host close report complete and settled, store
  closed. The P4.1 retained profile was intentionally kept
  (`tmp/p41-bob-uzNkKl`) because this TEST does not establish copy retirement.

Errors recorded during the run are the expected refused-writer path of the
held frame: `writer-refusal p42-child-asset-unavailable`, `receiver-work` and
`child-work` `asset-writer-failed`, and the aggregate `p42-attachment-close-failed`
reported by `socket-fence`; the same shape the withheld-asset witness records.
The refusal is a property of the held frame, not of the ordering claim.

## Delta against the handoff bytes (`c52a5847`)

`c52a5847161aa4b569585310eaa11f5b124c86c171fc23fb0b3517d30f9a30eb` (handoff) ->
`d251ac4d…` (this file):

1. `browserClose ??= browser.close()` in both places is replaced by one
   `closeBrowserOnce()` owner, so the main path and the finally path await the
   same promise instance; a timeout or a rejection cannot start a second
   browser close, and the retry still observes the original promise.
2. The bounded observation of the transport close after the barrier release
   is 15 s instead of 2 s. The transport close settles about 5.5 s after the
   release because Node's HTTP `server.close()` waits out the 5 s idle
   keep-alive timeout of the browser pages; the ordering is asserted by the
   event order, not by the wall-clock bound. A 2 s bound produced
   `p42-parent-close-unresolved` on the same bytes (failed run,
   `/srv/workers/adhoc/iliya/ef-p42-diagnostic.kiItOap4/run.log` SHA-256
   `cb15e74634aa535e51afdb656e97adf551d51fabb1847b87a6d05f41e48e4354`,
   `run.exit` 124 after the 240 s kill). That run is a failure, not a pass.

## Limits

One Firefox/Linux run of one synthetic C3 TEST app shell. Not an OS memory or
GC proof, not renderer realm retirement, not another Host or platform, and not
a claim about product projects. Reading `open-session.ts` in this branch, the
parent close observes its native cleanup through a 1 s bounded Effect timeout
(`connection-cleanup-pending`); this run held the barrier well inside that
window, and no longer hold was tested.
