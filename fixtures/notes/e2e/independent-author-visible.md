# Independent author visible Notes TEST

One visible run passed on the Mac on 2027-01-02 with the installed Journal archive
(1.0.0, `8d9297ce…`) through the ordinary Notes Electron window: History replaced by
Journal, permission refusal without a record, one `[Journal] Review history` record per
real action after the Journal wrapper is permitted, disable restores History, close
complete and settled (`c33-close-complete`, exit 0). Two `node --test` cases pass.

This is the same synthetic C3 Electron Notes shell as `c33-electron.sh`; no transport or
author archive changed. It is not renderer truth for production, independent view
execution, cross-Host qualification or P4.3.

## Files

- `independent-author-visible.test.ts.template` SHA-256
  `57609db9bd9a2de8343b81336a7f19de3d8bf71042ea759e08003aaf23a33e7f`.
- `c33-electron-child-1.0.1.ts.template` SHA-256
  `1ba0d258211a4f3cccfd2d54bac8eb2321e861b22ca9e94c64293ac8b1131439`: the #178 C3
  child with the verified Acme 1.0.1 identity and each seed's version compared.
- `independent-author-electron-pnpm-lock.yaml` SHA-256
  `ad0c7682d0875fcda3f9de5a3553a00364a53e5c01f53066f7e5295f045b3138`: derived from
  `c33-electron-pnpm-lock.yaml` with `pnpm 11.20.0` `install --lockfile-only` against
  the 1.0.1 SDK. The only delta is `@acme/projects-contract`: version 1.0.1, integrity
  `sha512-ZqEmR79Q4LkV3t6loMcrmHwW4KdORqKvuc9rZUAifNJJWaxUOIai+jaGr8iu8ieU/6Hmc0XIPdosEIDzcJthQQ==`,
  plus its `@notes/app-contract` depended-upon and the `react` peer.
- `c33-desktop-harness.ts.template` `f81493ef…` (unchanged from #178) records
  `c33-close-complete`; the stock desktop harness does not.
- The desktop bundle is rebuilt with the 1.0.1 SDK (`node desktop/build.ts`); ten of the
  eleven reviewed files are byte-identical, `renderer.js` is
  `ff991e993fc2ccea6099a0feb7ee1fb0d668b7114130ae8b35950b44ab98cd93` (it now contains the
  SDK's `uses` line and the `@notes/app-contract` module). Compare
  `independent-author-electron-desktop.sha256`.

## Inputs (archive SHA-256)

- Acme Projects 1.0.1 `7f7183b07f858b87acc461bbd2f5393d8df5bc61c936b89f8f2daf27447878b0`;
  owner SDK `c363725af7137306ea60f2420cdd4ecc146e24a433158a046296593045c42a78`.
- Bob History 1.0.0 `d808924ee5c3af8d5a70acdc40317a9da11948aa79cb709eeaed42ee0b14b750`.
- Journal 1.0.0 `8d9297cee3466bf37da63a4b3077065a0c513096f94059005d2ee58844f28b5b`;
  Kit manifest digest `71ef03b20450f3b0f368d50232d33a2336a1dea7e43296656ccea784e930f067`.
- Notes SDK `6905780925da3b33a5bf72ca7d46abc22fd4e3368447eb888f3e7044ea169677`; Host
  `d44a0815664d570cf12f46d0426e7005e68c269fc94655f79a9ded63ca1abaa0`; Core
  `a99fbe08eeb56fd74955dd6f4d5a7308173f94b0b7d5ca4f18485128bf9f7114`; GM Node
  projections `28af9022…`, `bd57876e…`, `aab43a31…`; History SDK `ca55159b…`.
- Electron 45.5.0 darwin-arm64 zip `00d345b061064de7e6e2c02bec7ffa1adb7ef488fe4b673bd8ad3e059a182245`
  (official `SHASUMS256.txt`); executable
  `Electron.app/Contents/MacOS/Electron` SHA-256
  `2d8c7df55d1cd0273761fee695e242689efa7c23fb753bed88e998a0a665ac90`.

## Recipe

Use a fresh synthetic TEST parent outside any repository that carries a top-level
`pnpm-workspace.yaml` array (pnpm 11.20.0 cannot parse that parent); place `input/`
with the archives above, `desktop-out/` and a private pnpm store.

1. `app/package.json` = `c33-electron-package.json`; `app/pnpm-workspace.yaml` =
   `c33-electron-workspace.yaml`; `app/pnpm-lock.yaml` =
   `independent-author-electron-pnpm-lock.yaml`; apply
   `patches/@mikro-orm__core@7.2.14.patch` (`2c757bc6…`); add `fixtures/notes/src` and
   `fixtures/notes/desktop` from EF `72c13b819a65d32f24258d13027e1a5f547a7736` and the GM
   projects fixture `gm/` from GM `81093164c9743604c1a54bf3414bdb446d23f951`
   (`tests/qualification/consumer-fixtures/projects-history/src`).
2. `pnpm install --frozen-lockfile --ignore-scripts --ignore-pnpmfile --strict-peer-dependencies --store-dir=<private>`
   (online once to fill the store; `--offline` then re-installs in 1.8 s, 79 packages).
   NB: the ordinary install reaches the registry on first use; no offline-only path
   exists for a cold store.
3. `node e2e/c33-renderer-setup.ts <app> <input/bob.plugin.tgz>` with
   `c33-electron-child-1.0.1.ts.template` present in `e2e/` as `c33-electron-child.ts.template`.
4. `node desktop/build.ts` (needs an app `tsconfig.json` with the package's strict
   defaults) to rebuild `desktop/out/`; compare to
   `independent-author-electron-desktop.sha256`.
5. Copy `c33-desktop-harness.ts.template` to `e2e/desktop-harness.ts` and
   `fixtures/notes/e2e/desktop-document.ts` from EF `72c13b81…` to
   `e2e/desktop-document.ts`; copy `independent-author-visible.test.ts.template` as
   `independent-author-visible.test.ts`.
6. Run with `EF_C33_TEST_APP`, `EF_C33_INPUT`, `EF_AUTHOR_DATA_PARENT`,
   `EF_ELECTRON_PATH`, `EF_ELECTRON_SHA256`, `TMPDIR` set:
   `node --test independent-author-visible.test.ts`.

## Observed

- Refusal path: the first `Create a task` asks `app/issues.create` (acme/projects
  requests send) and `acme/projects/create-task` (bob/history requests send); answering
  both with `Refuse …` leaves the Note list empty (no record) and closes
  `c33-close-complete` (exit 0).
- Grant path: after answering the first two asks with `Always allow`, a second
  `Create a task` runs the acme handler unwrapped (record `Review history`) and asks the
  Journal wrapper (`acme/projects/create-task`, independent/journal requests send) — a
  not-yet-permitted wrapper is skipped by the Host. After allowing it, each further
  action writes exactly one `[Journal] Review history` record. Disabling the plugin in
  the Plugins tab restores the History article and removes Journal.
- Close is complete and settled once per window; the retained TEST data stays under
  the owned data parent.
