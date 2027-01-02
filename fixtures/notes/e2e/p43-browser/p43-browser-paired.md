# P4.3c paired Firefox TEST — one fresh command

This is the checked-in closure of the P4.3a/b Firefox pair: two independent
processes (synthetic Notes on SQLite and synthetic Workspace on PostgreSQL), one
installed Bob archive, one independent Carol archive, a real authorized action in
each application, a Workspace write refusal that creates no record, and Workspace
still live after Notes closes and its Host reports complete and settled. One
shared paired runner and one shared browser bridge serve both applications.

It does not prove physical disable cleanup while the Notes Host stays open, a
Workspace process restart, choice persistence, or a hostile same-UID process.

## Prerequisites (all external, all verified by hash)

- Linux x86_64, Node `v26.12.1` in `P43_NODE_BIN`, pnpm `11.20.0` in `P43_PNPM_BIN`
  (invoke pnpm with that Node; a shim that starts another Node fails the engine gate).
- A fresh private `0700` parent `P43_PARENT` containing `input/`, `store/`, `tmp/`,
  `cache/npm/`, `cache/xdg/`, and the exact prepared archives required by
  `fixtures/workspace/test/p43-paired.md` (`bob.plugin.tgz`, `acme.plugin.tgz`,
  `acme-sdk.tgz`, `notes-sdk.tgz`, `history-sdk.tgz`, `ef-core.tgz`, `ef-host.tgz`
  with the 93e cohort pin, `gm-node-*.tgz`, `fixture.json`) plus the independent
  Carol archive `carol.plugin.tgz` SHA-256
  `db59d5264296b68e9a7d1a0daf483571c6d656459991f2de1972edf2adddbe19`.
- The pinned GM checkout at `P43_GM`, the disposable PostgreSQL bin directory at
  `EF_PROJECT_POSTGRES_BIN`, and a Playwright browser directory containing
  `firefox-1572` at `PLAYWRIGHT_BROWSERS_PATH` (the observer pins the executable
  SHA-256 `e6310be5c0676269cd7361da247d52687fd2ea5c0edd739d201525350e7859f1`).

The checkout must retain commit `457f4419a07c66b1be5f975bdc6eb132b597b081`, from
which the prepare script reads `fixtures/notes/src` and the patch. The private store
is reused by the runner install; packages absent from it are fetched from the
registry at the pinned lock versions.

## The command

```sh
P43_PARENT=/absolute/private/parent \
P43_GM=/absolute/gm-checkout \
EF_PROJECT_POSTGRES_BIN=/absolute/pgsql/bin \
P43_NODE_BIN=/absolute/node-v26.12.1-linux-x64/bin \
P43_PNPM_BIN=/absolute/pnpm-11.20.0/bin \
PLAYWRIGHT_BROWSERS_PATH=/absolute/playwright-browsers \
sh fixtures/notes/e2e/p43-browser/p43-browser-pair.sh
```

The script:

1. verifies `p43-browser-pins.txt`, the Carol archive pin and the absence of an
   earlier run directory;
2. runs the prepare-only script with the 93e cohort to create fresh
   `notes-app/` and `workspace-app/`;
3. reconstitutes the 11 shared paired-runner files with
   `p42-reconstitute.py`, places the shared loader and the shared browser bridge
   in `dev-runner/shared/`, and copies the pinned observer and the three desktop
   bundle sources;
4. installs the pinned runner dependencies and compiles the two pinned bundles
   (`script.js` `5b3fef2bcaabe451849d439a64cc58137ed628bc8db082a3f47fec19f549db7d`,
   `frame.js` `a1728dba66329c452f923aa6dad07b8ff4d38ba302a0494ff46731403f8ac35f`).
   esbuild embeds module path comments, so bundle bytes depend on the install
   layout: these pins are the self-contained fresh-install build, not the earlier
   symlinked-layout bytes (`cd160843…`/`d9e41f52…`) of the previous Firefox run;
5. materializes the browser bindings into both prepared applications and checks
   the resulting application/supervisor hashes;
6. starts the supervisor, which creates a new `pair-runs/ef-p43-two-process-*`
   root and retains any uncertain owner instead of killing it.

The supervisor prints the evidence root on success and writes `receipt.json`
there. It removes its private lease only after the receipt is durable.

## What the second application reuses

Notes and Workspace each supply one explicit binding to the shared paired runner:
their Area, Subject, display opening, assets and limits. Loader boot, the Host
testing/Effect child driver, the private session file and the transport
release/retire/close gate all live once in the shared browser bridge
(`fixtures/notes/e2e/p42-shared-runner/paired-app-bridge.mjs`, pinned by both
applications). Workspace keeps only its product policy (`application-policy.ts`,
`application-data.ts`) and its stores (`plugin-storage.ts`); none of admission,
opening, generation, revoke, custody or cleanup is carried a second time.

## Observed run (2027-01-02, Hetzner `workers-fsn1-01`)

One execution of this exact command completed exit 0 in 20.6 s:

- receipt `pair-runs/ef-p43-two-process-B4vhhE/receipt.json` SHA-256
  `489c5a5aebc031723285b889ce8f1bc516f1da18613ba4e402ca23c6d136843a`
  (201 B owner record `35c8254c…`), `result: orchestration-assertions-passed`,
  `noteProject: Парус`, `workspaceProject: Берег`, two Carol deliveries
  `webDigest 16993949…` (79 B), `browserErrors.count: 0`;
- notes PID 1838825, workspace PID 1838893; supervisor lease removed, no owner
  process left behind; operator observed the two pre-existing retained owners
  of the earlier 93e scratch untouched;
- bridge `paired-app-bridge.mjs` `a61a0570…`, bundles `5b3fef2b…` / `a1728dba…`,
  supervisor `395a30f0…`, notes child `b991fe39…`, workspace child `1e79f507…`.

The earlier Firefox witness receipt `7e3412ab…` remains attached to its own bytes
(the pre-bridge sources and the symlinked-layout bundle hashes `cd160843…` /
`d9e41f52…`). This run does not prove the limitations listed above.
