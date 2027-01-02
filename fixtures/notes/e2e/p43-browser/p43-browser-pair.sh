#!/bin/sh
# P4.3c fresh paired browser TEST: prepare both applications, reconstitute the
# shared paired runner, install the pinned runner dependencies, build the two
# pinned bundles, then run one two-process Notes+Workspace pair in Firefox.
# Never reuses an existing run directory; a refused command creates no record.
set -eu
umask 077
: "${P43_PARENT:?absolute private parent with input/, store/, tmp/, cache/ required}"
: "${P43_GM:?absolute pinned GM checkout required}"
: "${EF_PROJECT_POSTGRES_BIN:?absolute disposable PostgreSQL bin required}"
: "${P43_NODE_BIN:?absolute node 26.12.1 bin directory required}"
: "${P43_PNPM_BIN:?absolute pnpm 11.20.0 bin directory required}"
: "${PLAYWRIGHT_BROWSERS_PATH:?absolute Playwright browser directory with firefox-1572 required}"
case "$P43_PARENT:$P43_GM:$EF_PROJECT_POSTGRES_BIN:$P43_NODE_BIN:$P43_PNPM_BIN:$PLAYWRIGHT_BROWSERS_PATH" in
  /*:/*:/*:/*:/*:/*) ;;
  *) echo 'p43-absolute-path-required' >&2; exit 1 ;;
esac
here=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd -P)
repo=$(CDPATH= cd -- "$here/../../../.." && pwd -P)
export PATH="$P43_NODE_BIN:$P43_PNPM_BIN:$PATH"
test "$(node --version)" = v26.12.1
test "$(pnpm --version)" = 11.20.0
parent=$(CDPATH= cd -- "$P43_PARENT" && pwd -P)
test "$parent" = "$P43_PARENT"
dev="$parent/dev-runner"
workspace="$repo/fixtures/workspace/test/p43-browser"
# Every checked-in source and pin is verified before anything is materialized.
(cd "$repo" && sha256sum -c "$here/p43-browser-pins.txt")
printf '%s  %s\n' db59d5264296b68e9a7d1a0daf483571c6d656459991f2de1972edf2adddbe19 "$parent/input/carol.plugin.tgz" | sha256sum -c
test ! -e "$parent/pair-runs" && test ! -L "$parent/pair-runs"
# 1. Prepare fresh Notes (SQLite) and Workspace (PostgreSQL) applications. No Host or pair starts.
P43_HOST93E=1 P43_PARENT="$parent" P43_GM="$P43_GM" sh "$repo/fixtures/workspace/test/p43-prepare.sh"
# 2. Reconstitute the shared paired runner into its own private directory.
test ! -e "$dev" && test ! -L "$dev"
mkdir -m 700 "$dev" "$dev/e2e" "$dev/shared" "$dev/desktop" "$dev/bundles"
python3 "$repo/fixtures/notes/e2e/p42-shared-runner/p42-reconstitute.py" "$repo/fixtures/notes/e2e/p42-installed-witness" "$dev"
mv "$dev/e2e/p42-verified-loader.mjs" "$dev/shared/p42-verified-loader.mjs"
cp "$repo/fixtures/notes/e2e/p42-shared-runner/paired-app-bridge.mjs" "$dev/shared/paired-app-bridge.mjs"
cp "$here/p43-browser.mjs.template" "$dev/e2e/p43-browser.mjs"
cp "$repo/fixtures/notes/desktop/components.tsx" "$dev/desktop/components.tsx"
cp "$repo/fixtures/notes/e2e/desktop-i8b-transport.ts" "$dev/e2e/desktop-i8b-transport.ts"
cp "$repo/fixtures/notes/e2e/desktop-w1-verified-loader.ts" "$dev/e2e/desktop-w1-verified-loader.ts"
cp "$here/p42-browser-package.json.template" "$dev/package.json"
cp "$here/p42-browser-pnpm-workspace.yaml" "$dev/pnpm-workspace.yaml"
cp "$here/p42-browser-pnpm-lock.yaml" "$dev/pnpm-lock.yaml"
# 3. Materialize the browser bindings into the prepared applications.
cp "$here/p43-notes-owner.ts.template" "$parent/notes-app/p43-notes-owner.ts"
cp "$here/notes-p42-binding.ts.template" "$parent/notes-app/src/notes-p42-binding.ts"
cp "$here/notes-p42-browser.ts.template" "$parent/notes-app/src/notes-p42-browser.ts"
mkdir -m 700 "$parent/workspace-app/e2e"
cp "$repo/fixtures/notes/e2e/asset-owner.ts" "$parent/workspace-app/e2e/asset-owner.ts"
cp "$workspace/paired-child-browser.ts.fixture" "$parent/workspace-app/paired-child.ts"
cp "$workspace/p42-workspace-binding.ts.template" "$parent/workspace-app/p42-workspace-binding.ts"
cp "$workspace/p42-workspace-runtime.ts.template" "$parent/workspace-app/p42-workspace-runtime.ts"
cp "$workspace/p43-supervisor-browser.mjs.template" "$parent/p43-supervisor-browser.mjs"
printf '%s  %s\n' 1e79f5071df399fe3971191c271a9dc5e86d2566205f63ec9b16c043148907bc "$parent/workspace-app/paired-child.ts" \
  b991fe3916fb88df6f53a4d18c1134b8dd1984f6821bd70bf9458634a7744891 "$parent/notes-app/p43-notes-owner.ts" \
  395a30f0e4f31ff78ad9545397408df253baa270018218152cf16b5d4ce24a6f "$parent/p43-supervisor-browser.mjs" | sha256sum -c
# 4. Install the pinned runner dependencies and compile the two pinned bundles.
export TMPDIR="$parent/tmp" PNPM_CONFIG_STORE_DIR="$parent/store" npm_config_cache="$parent/cache/npm" XDG_CACHE_HOME="$parent/cache/xdg"
(cd "$dev" && pnpm install --frozen-lockfile --ignore-scripts --ignore-pnpmfile --strict-peer-dependencies --store-dir="$parent/store")
printf '%s\n' 'import { compileP42Bundles } from "./e2e/p42-runner.ts"' \
  'import { writeFile } from "node:fs/promises"' \
  'const bundles = await compileP42Bundles(process.cwd())' \
  'if (bundles.scriptSha256 !== "5b3fef2bcaabe451849d439a64cc58137ed628bc8db082a3f47fec19f549db7d" || bundles.frameScriptSha256 !== "a1728dba66329c452f923aa6dad07b8ff4d38ba302a0494ff46731403f8ac35f") throw new Error("p43-bundle-pin-mismatch")' \
  'await writeFile("bundles/script.js", bundles.script, { mode: 0o600 })' \
  'await writeFile("bundles/frame.js", bundles.frameScript, { mode: 0o600 })' > "$dev/build-bundles.mjs"
(cd "$dev" && node build-bundles.mjs)
rm -f "$dev/build-bundles.mjs"
# 5. Stage the reviewed Workspace outer owner with its pinned relative import closure.
qual="$parent/qualification"
test ! -e "$qual" && test ! -L "$qual"
mkdir -m 700 "$qual" "$qual/tests" "$qual/tests/qualification" "$qual/tests/qualification/artifact" "$qual/tests/fixtures" "$qual/tests/fixtures/packaged-artifact"
cp "$repo/package.json" "$qual/package.json"
cp "$repo/tests/qualification/artifact/workspace-paired-owner.ts" "$repo/tests/qualification/artifact/workspace-paired-channel.ts" \
  "$repo/tests/qualification/artifact/project-postgres.ts" "$repo/tests/qualification/artifact/project-packet.ts" \
  "$repo/tests/qualification/artifact/native-tools.ts" "$repo/tests/qualification/artifact/author-project.ts" \
  "$qual/tests/qualification/artifact/"
cp "$repo/tests/fixtures/packaged-artifact/project-kit-profile.ts" "$repo/tests/fixtures/packaged-artifact/title-kit-profile.ts" \
  "$qual/tests/fixtures/packaged-artifact/"
mkdir -m 700 "$qual/deps"
printf '{"name":"p43-owner-deps","private":true,"type":"module"}\n' > "$qual/deps/package.json"
(cd "$qual/deps" && pnpm add --ignore-scripts --ignore-pnpmfile --strict-peer-dependencies --store-dir="$parent/store" --save-exact yaml@2.9.0 node-or-bun@0.3.0)
cp -a "$qual/deps/node_modules" "$qual/node_modules"
printf '%s  %s\n' c9c9b9ece192c80048110835b73d662902d00f2b0c37f6e2cdaff8fdd209a30e "$qual/package.json" \
  88bdb65f364ad05c29b950cf093bb9adda76cebca1f8705626de9d699dbcbd86 "$qual/tests/qualification/artifact/workspace-paired-owner.ts" | sha256sum -c
# 6. Run one fresh two-process browser pair. The supervisor retains uncertain owners.
mkdir -m 700 "$parent/pair-runs"
export P43_TEST_ONLY=1 P43_SCRATCH_PARENT="$parent/pair-runs"
export P43_BOB_ARCHIVE="$parent/input/bob.plugin.tgz"
export P43_NOTES_SCRIPT="$parent/notes-app/p43-notes-owner.ts"
export P43_NOTES_SCRIPT_SHA256=b991fe3916fb88df6f53a4d18c1134b8dd1984f6821bd70bf9458634a7744891
export P43_WORKSPACE_SCRIPT="$qual/tests/qualification/artifact/workspace-paired-owner.ts"
export P43_WORKSPACE_SCRIPT_SHA256=88bdb65f364ad05c29b950cf093bb9adda76cebca1f8705626de9d699dbcbd86
export P43_P42_RUNNER="$dev/e2e/p42-runner.ts" P43_P42_LOADER="$dev/shared/p42-verified-loader.mjs"
export P43_P42_BUNDLE_DIR="$dev/bundles" P43_P42_OBSERVER="$dev/e2e/p43-browser.mjs" P43_P42_DEV_ROOT="$dev"
export P43_P42_SCRIPT_SHA256=5b3fef2bcaabe451849d439a64cc58137ed628bc8db082a3f47fec19f549db7d
export P43_P42_FRAME_SHA256=a1728dba66329c452f923aa6dad07b8ff4d38ba302a0494ff46731403f8ac35f
export P43_P42_CAROL="$parent/input/carol.plugin.tgz"
export EF_C33_INPUT="$parent/input" EF_PROJECT_POSTGRES_BIN EF_WORKSPACE_JOIN_APP="$parent/workspace-app"
node "$parent/p43-supervisor-browser.mjs"
