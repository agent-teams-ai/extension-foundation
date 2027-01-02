# Shared P4.2/P4.3 TEST source

This source-only recipe reconstitutes the shared synthetic browser runner used by the paired TEST. It uses the existing `p42-installed-witness` templates and their combined-custody patch, then applies the reviewed startup and bounded-response delta. It does not create a Host, install packages, copy bundles, or run a browser. Workspace and Notes retain their own Area, subject, Host/Effect bindings and resource owners.

Create a fresh disposable app directory with an empty `e2e` directory. Both must be real directories owned by the invoking user with no group/world permissions. From this directory run:

```sh
python3 p42-reconstitute.py /absolute/path/to/p42-installed-witness /absolute/path/to/app
```

The script verifies every input SHA before use, reconstructs in a private temporary directory, checks the combined intermediate and all 11 output SHA values, and creates each destination exclusively. Existing targets cause refusal. A failed or interrupted publication can leave partial output: treat that app as unready and create a new disposable app. The script requires Python 3, Git and a filesystem supporting `O_NOFOLLOW`, `O_EXCL` and directory file descriptors. Do not run it against an existing app with valuable files.

The result contains seven companion browser/transport support files, the exact 93e TEST successor server, the custody helper, one shared runner and the verified loader. It deliberately omits the old standalone witness test. The paired supervisor, app-specific wiring, SDKs, package archives, node_modules, browser binaries and script/frame bundles are separate inputs. Their own provenance, lock, installation parity, private lease, browser-context close and cleanup must be checked by the paired workflow. The loader verifies only its local source roster and passed-in bundle hashes; it does not verify the external dependency closure or protect against a hostile process with the same UID.

The startup successor corresponds to server SHA-256 `dacfce0817ac9eb30ee2293594c1e355acb958e1490d1fb38b18cb44e0d6c6d2`, shared runner `de19de3710fd9b634746ee6492b457d939dbae20b2ca1d2ea3b507d4a53d1bc1`, and loader `fc2d26d5f07de7151a64431142f84af56f88174bdd2f2d9fb55f3aa8f9404e12`. Reconstitution does not itself repeat or upgrade any existing runtime evidence.

## Shared browser bridge

`paired-app-bridge.mjs` (SHA-256 `a61a057050d446d4ba1b7828df347e6f75ee73d945c0a202015f2432997045f7`) is the one shared owner of the paired browser bridge. Both paired applications load it from pinned bytes beside the loader and pass their single explicit binding (Area, Subject, opening, assets, limits) to the shared runner. It contains loader boot (`bootP42Loader`), the application's own Host/testing and Effect child driver (`openChildDriver`), the owned-root check, the transport shape assertion and the session publish/release/retire/close gate (`createBrowserGate`). Neither application carries its own copy of opening, custody, session or cleanup logic. It is not part of the 11-file reconstitution output and is copied separately by `fixtures/notes/e2e/p43-browser/p43-browser-pair.sh`.

The file is executed directly, without a build step: both applications load it from bytes they verify against a pinned SHA-256 next to the pinned loader, so compiled output would have to be re-pinned and re-reviewed on every source edit and the build step itself would become an unverified input. `// @ts-check` plus the JSDoc types on the exported surface (`bootP42Loader`, `openChildDriver`, `ownedRoot`, `assertTransport`, `createBrowserGate`) are checked by the repository tooling typecheck (`tsconfig.tooling.json`).
