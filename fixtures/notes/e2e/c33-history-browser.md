# Installed C3.3 History browser TEST with a stdin-owning carrier

One observed run of the installed Notes History path in a real browser (Firefox):
real owner write, installed Bob 1.0.0 tab, P7/P8 openings, a held P7 response across
revoke→regrant, a closed neighbour opening, and a disabled/enabled generation.
The run is driven by a carrier that owns the child's stdin channel, because the
Notes child's ownership of a pending cleanup is tied to that channel.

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
releases EOF, then reports the child's own exit and markers.

## Running

Inputs (all verified by hash inside the test):
`bob.plugin.tgz d808924e…`, `acme.plugin.tgz 0f86a8a2…`, `fixture.json 80162c74…`.

```sh
# Already prepared, isolated C3 Notes app (src/, e2e/, desktop/, gm/, node_modules).
# The test is built against that app's own installed sources; nothing is downloaded.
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
C33_CARRIER_LOGS="$D/logs-pending" C33_HOLD_MS=2000 C33_WAIT_MS=20000 \
node "$D/carrier.mjs" node c33-pending-child.mjs
```

## Observed receipt (1 Jan 2027, workers-fsn1-01)

- Node v26.11.1, engine Firefox (`firefox-1572`), Playwright from the installed app.
- `c33-history-browser.test.ts` sha256 `3c1d77843d6b6b803bb423eeb7c28ac44c4b7eda121c69446087009abe77e6f1`
- `c33-carrier.mjs` sha256 `270c0c136218791bd644ee8f8788732d831f967f2feb096cdf6519ad2f00b8f2`
- Installed app sources (unchanged, symlinked): `src/application.ts c1d62ecb…`,
  `e2e/c33-electron-wiring.ts 7aa8ba18…`, `desktop/components.tsx 310849a4…`,
  `e2e/asset-owner.ts dc67978a…`, `e2e/desktop-i8b-server.ts 022cfc50…`,
  `e2e/desktop-i8b-transport.ts f1143ced…`, `e2e/desktop-w1-verified-loader.ts
  02bdfdfe…`, `package.json 34e0b6b9…`.
- Carrier: `spawned child pid=3185947`, `verdict exit=0 signal=null markers=0
  settled=true`, carrier exit 0. Test: `✔ installed Bob reads two owner histories
  through scoped browser openings (4538ms)`, `pass 1`, `fail 0`, 7 installed view
  reads (`notes-i8b-read`).
- Negative control: child alive at +2000 ms and +4000 ms with
  `notes-startup-cleanup-pending` seen, released once, then `notes-cleanup-pending`
  on the child's own exit; carrier `verdict exit=1 markers=2 settled=false`.

## Per-bullet result

| Step | Observation | Result |
| --- | --- | --- |
| Seed | P7 r4→r5 and P8 r10→r11 with Bob disabled; independent `projects.readHistory` returns the one entry at 5 and 11 | passed |
| Open | P8 (O2) opened and read, P7 (O1) opened and read, P8 read again; the installed tab renders the entry text once per view | passed |
| Substitute | O1 asks P8 and O2 asks P7; both refused, no read reached the owner (`reads8`/`reads7` unchanged) | passed |
| Revoke a grant | P7 read held after admission; grant revoked, restored, then released; the held response is refused at delivery, both old P7 links are refused, P8 keeps working, views are not disposed by the read revocation, a new P7 open succeeds | passed |
| Close one opening | One P7 opening closed; its read is refused while the neighbour opening and P8 keep access | passed |
| Disable the generation | Bob disabled, both projects renamed again (6 and 12), Bob re-enabled; old openings refuse, new opens show both entries once each | passed |
| Unauthorized subject | not exercised here: the Notes fixture's `applicationRights` is single-owner, so a second subject is refused before the capability | pending |
| Session substitution with equal rights | needs the same second subject; the sibling openings in this run share the single owner | pending |

## What remains

- Second-subject and session-substitution observations need the Notes fixture (or a
  TEST entry) to expose an explicit rights policy for a second account, as the
  installed JSDOM template does; the browser entry passes the app's own rights.
- The run leaves its data directory (`Retained C33 browser TEST data: …`) for
  inspection; it is small and holds no secrets.
