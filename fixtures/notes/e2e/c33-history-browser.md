# Installed C3.3 History browser TEST with a stdin-owning carrier

One observed run of the installed Notes History path in a real browser (Firefox):
real owner write, installed Bob 1.0.0 tab, P7/P8 openings, project substitution, a
second account with an explicit TEST rights policy, equal-rights session
substitution, a held P7 response across revoke→regrant, a closed neighbour opening,
and a disabled/enabled generation. The run is driven by a carrier that owns the
child's stdin channel, because the Notes child's ownership of a pending cleanup is
tied to that channel.

## Who owns the Notes child and channel

From `fixtures/notes/src/main.ts` and `fixtures/notes/src/application.ts`:

- The child (`node main.ts <data dir> [--connections]`) reads one JSON command per
  stdin line and ends when stdin ends.
- Startup cleanup pending: `main` writes `{"code":"notes-startup-cleanup-pending"}`
  and then reads stdin **to EOF** before calling the retained `error.close()`. Only
  after EOF does it report `notes-cleanup-pending` when the report is not complete
  and settled, then rethrows.
- Startup cleanup unresolved: `main` writes
  `{"code":"notes-startup-cleanup-unresolved"}`, reads stdin to EOF, keeps the ORM
  owner reachable with `keepGuard()` and rethrows. There is no Host close handle to
  retry; the caller must not treat EOF as settlement.
- Unfinished close on an ordinary EOF: the command loop ends, `application.close()`
  is awaited, and an incomplete or unsettled report writes `notes-cleanup-pending`
  and sets exit code 1.

So the child's stdin write end is the caller's ownership token: whoever holds it
owns the child's lifetime while cleanup is pending. A standalone `node:test` process
shares its stdin with the runner and cannot promise that ownership, so the carrier
below is the sole owner: it spawns the child with a pipe, never closes that pipe on
a timer alone, and on a pending marker first proves the child is still alive, then
releases EOF, then reports the child's own markers and exit code.

## Second account (TEST scope only)

`openApplication` takes an optional TEST-only `rights` policy
(`fixtures/notes/src/application.ts`). Without it the Notes fixture is single-owner
and any second subject is refused before its capability is reached. The browser run
passes a policy that lets the second subject ("guest") use only the History read
target against object `test/project: ["P8"]`, plus an `area.allow` grant for the
same object; the app's own capability still decides per subject via its grants.
No Host file changes.

## Running

Inputs (all verified by hash inside the test):
`bob.plugin.tgz d808924e…`, `acme.plugin.tgz 0f86a8a2…`, `fixture.json 80162c74…`.

```sh
# Already prepared, isolated C3 Notes app (src/, e2e/, desktop/, gm/, node_modules),
# with the TEST rights option applied to src/application.ts.
D=/path/to/scratch
cp c33-history-browser.test.ts.template "$D/app/c33-history-browser.test.ts"
cp c33-carrier.mjs "$D/carrier.mjs"

TMPDIR="$D/tmp" \
PLAYWRIGHT_BROWSERS_PATH=/path/to/browsers \
EF_P41_APP="$D/app" \
EF_P41_INPUT=/path/to/input \
EF_KIT_BROWSER=firefox \
C33_CARRIER_LOGS="$D/logs" \
node "$D/carrier.mjs" node --test c33-history-browser.test.ts
```

The carrier prints `verdict exit=0 … settled=true` and exits 0 only when the child
exited 0 **and** no pending marker was seen. `C33_HOLD_MS` (default 3000) is the
observed hold window; `C33_WAIT_MS` is only a deadline, never a release.

Negative control for the carrier itself:

```sh
C33_CARRIER_LOGS="$D/logs-pending" C33_HOLD_MS=2000 C33_WAIT_MS=30000 \
node "$D/carrier.mjs" node c33-pending-child.mjs
```

## Observed receipts (1 Jan 2027, workers-fsn1-01, Node v26.11.1, Firefox `firefox-1572`)

Two runs on two different byte sets; the first result stays attached to its bytes.

**Run 2 (current template, with the second account and session substitution)**
- `c33-history-browser.test.ts` sha256 `21c29722abc93ec44f350b5dea3aa8169fb69e9d729f4ce006c1b35f02e3d34b`
- `src/application.ts` in the run's app sha256 `624a6cbff711ec09005802466f0e44052ea319d5c5c05b261c50d4c175ca0238`
  (installed `c1d62ecb…` plus the two-line TEST `rights` option; the same delta is in
  `fixtures/notes/src/application.ts` here)
- carrier `270c0c136218791bd644ee8f8788732d831f967f2feb096cdf6519ad2f00b8f2`
- carrier `verdict exit=0 signal=null markers=0 settled=true`, exit 0; test
  `✔ … (5588 ms)`, `pass 1 fail 0`, 10 installed view reads

**Run 1 (earlier template, single owner, no `rights` option)**
- `c33-history-browser.test.ts` sha256 `3c1d77843d6b6b803bb423eeb7c28ac44c4b7eda121c69446087009abe77e6f1`
- installed sources unchanged (symlinked): `src/application.ts c1d62ecb…`,
  `e2e/c33-electron-wiring.ts 7aa8ba18…`, `desktop/components.tsx 310849a4…`,
  `e2e/asset-owner.ts dc67978a…`, `e2e/desktop-i8b-server.ts 022cfc50…`,
  `e2e/desktop-i8b-transport.ts f1143ced…`, `e2e/desktop-w1-verified-loader.ts
  02bdfdfe…`, `package.json 34e0b6b9…`
- carrier `verdict exit=0 markers=0 settled=true`; test `pass 1 fail 0`, 7 reads

**Run 3 (GM canonical cohort 5303c6b7, from #186's vendor archives)**
- `c33-history-browser.test.ts` `21c29722abc93ec44f350b5dea3aa8169fb69e9d729f4ce006c1b35f02e3d34b`
- `src/application.ts` `624a6cbff711ec09005802466f0e44052ea319d5c5c05b261c50d4c175ca0238`
- `@get-modular` from the vendored files: core `799771db…`, assembly `85f2833c…`,
  resources `e53066c8…`, conformance `4939c7db…`, effect `edd92346…`;
  `gm/` from GM `5303c6b73c4807de64451d2e27e0809cf8340121`
  (`open-file-project-store.ts` `3ad68297…`; the fixture source changed only there
  against `81093164`). `live-module-updates 0.6.0` (`bb63ce51…`) is in the cohort but
  not installed here — the Notes browser path does not consume it.
- carrier `verdict exit=0 signal=null markers=0 settled=true`, exit 0; test
  `✔ … (5622 ms)`, `pass 1 fail 0`, 10 view reads.
- `c33-installed.sh`, `c33-installed.check.ts`, `c33-package.json` and
  `c33-pnpm-lock.yaml` now pin this cohort (GM `5303c6b7`, Projects fixture tree
  `c5f1c8f6…`, `packages/assembly` tree `aa669ce1…`, the three `get-modular-*.tgz`
  archives and their SRIs). Runs 1 and 2 used the earlier cohort (see the
  R2/R3 table below) and keep their own results.

**Carrier negative control** (`c33-pending-child.mjs` sha256 `f2cc2b9f…`):
child alive at +2000 ms and +4000 ms with `notes-startup-cleanup-pending`, released
once, then `notes-cleanup-pending` on the child's own exit; carrier
`verdict exit=1 markers=2 settled=false`.

## Per-bullet result (run 2)

| Step | Observation | Result |
| --- | --- | --- |
| Seed | P7 r4→r5 and P8 r10→r11 with Bob disabled; independent `projects.readHistory` returns the one entry at 5 and 11 | passed |
| Open | P8 (O2) opened and read, P7 (O1) opened and read, P8 read again; the installed tab renders the entry text once per view | passed |
| Substitute | O1 asks P8 and O2 asks P7; both refused, no read reached the owner (`reads8`/`reads7` unchanged) | passed |
| Unauthorized subject | guest (P8 grant only) reads P8 and is refused P7; `reads7` unchanged | passed |
| Session substitution | the P8 opening's session cookie is swapped to the equal-rights guest session and reloaded: P8 still reads, P7 still refused | passed |
| Revoke a grant | P7 read held after admission; grant revoked, restored, then released; the held response is refused at delivery, both old P7 links are refused, P8 keeps working, views are not disposed by the read revocation, a new P7 open succeeds | passed |
| Close one opening | One P7 opening closed; its read is refused while the neighbour opening and P8 keep access | passed |
| Disable the generation | Bob disabled, both projects renamed again (6 and 12), Bob re-enabled; old openings refuse, new opens show both entries once each | passed |

## Inputs against GM's R2/R3 pointer (`transfer-2027-01-01/GM-TO-EF.md`)

The installed cohort this run used is **not** GM's §1 cohort:

| Package | In this run's app | GM §1 (R2/R3 cohort) | GM §6 (historical P3.4) |
| --- | --- | --- | --- |
| `@get-modular/core 0.9.0` | `gm-node-core.tgz 28af9022…` | `799771db…` | `28af9022…` (same) |
| `@get-modular/resources 0.3.0` | `gm-node-resources.tgz aab43a31…` | `e53066c8…` | `aab43a31…` (same) |
| `@get-modular/assembly 0.9.0` | `gm-node-assembly.tgz bd57876e…` | `85f2833c…` | `f90a3d31…` (differs) |
| `@get-modular/conformance 0.7.0` | absent | `4939c7db…` | absent |
| GM Projects source (`app/gm`) | commit `81093164…` | materializer `cefd350c…` | older P3.4 source |

`@extension-foundation/core` and `/host` are `0.2.0` (`ef-core.tgz a99fbe08…`,
`ef-host.tgz d44a0815…` in the input directory). The archive hashes above are the
`file:` archives the app was installed from; the same-named npm versions are
different bytes in both cohorts. So these observations stand for these bytes only
and are **not** a qualification of the §1 R2/R3 cohort.

Run 3 is on the cohort #186 vendors (source GM `5303c6b7`): core `799771db…`,
assembly `85f2833c…`, resources `e53066c8…` and conformance `4939c7db…` equal GM §1;
`@get-modular/effect 0.4.0` `edd92346…` is additional (not in GM §1); and the
vendored `live-module-updates 0.6.0` `bb63ce51…` (56272 B, source `58e03be4`) is
**not** the archive in GM's pointer §3 (`a1018b3c…`, 55763 B, source `00c6b3cd`).
Hashes are pinned, so the result carries to #186's merge; #186 was still open at
`953512d7` when run 3 executed. `c33-installed.sh` and its check still pin Node
26.12.1 and pnpm 11.20.0; run 3 executed the browser template directly on Node
26.11.1 with the vendored archives unpacked into the app's `node_modules`.
