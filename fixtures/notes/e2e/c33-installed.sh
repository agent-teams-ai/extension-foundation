#!/bin/sh
# Linux scoped read witness, not the full C3.3/I8b matrix.
# TEST only: isolated parent contains input/ archives and private store/, tmp/.
# EF_C33_PARENT and EF_C33_GM must be absolute; PATH supplies pinned Node/pnpm.
set -eu
: "${EF_C33_PARENT:?set EF_C33_PARENT to the isolated TEST parent}"
: "${EF_C33_GM:?set EF_C33_GM to the exact GM checkout}"
case "$EF_C33_PARENT" in /*) ;; *) echo 'EF_C33_PARENT must be absolute' >&2; exit 1;; esac
case "$EF_C33_GM" in /*) ;; *) echo 'EF_C33_GM must be absolute' >&2; exit 1;; esac
HERE=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd -P)
REPO=$(CDPATH= cd -- "$HERE/../../.." && pwd -P)
PARENT=$(CDPATH= cd -- "$EF_C33_PARENT" && pwd -P)
GM=$(CDPATH= cd -- "$EF_C33_GM" && pwd -P)
INPUT="$PARENT/input"
APP_NAME=${EF_C33_APP_NAME:-app-clean}
case "$APP_NAME" in app-[A-Za-z0-9_-]*) ;; *) echo 'EF_C33_APP_NAME must start with app- and contain only letters, digits, underscore or hyphen' >&2; exit 1;; esac
case "$APP_NAME" in *[!A-Za-z0-9_-]*) echo 'invalid EF_C33_APP_NAME' >&2; exit 1;; esac
APP="$PARENT/$APP_NAME"
test "$(node --version)" = v26.12.1
test "$(pnpm --version)" = 11.20.0
test "$(git -C "$GM" rev-parse HEAD)" = 5303c6b73c4807de64451d2e27e0809cf8340121
test "$(git -C "$GM" rev-parse HEAD:tests/qualification/consumer-fixtures/projects-history/src)" = c5f1c8f6e2eddc50ab52dd525b33b5433dce6562
test "$(git -C "$GM" rev-parse HEAD:packages/assembly)" = aa669ce1cc5b8356ea78ca1c13f697dd15f93a08
git -C "$GM" diff --quiet HEAD -- tests/qualification/consumer-fixtures/projects-history/src packages/assembly
git -C "$REPO" diff --quiet 250e8154f763a43eafa1d1eda7f3520228ff7386 -- fixtures/notes/src patches/@mikro-orm__core@7.2.14.patch
(
  cd "$INPUT"
  sha256sum -c <<'SHA'
d808924ee5c3af8d5a70acdc40317a9da11948aa79cb709eeaed42ee0b14b750  bob.plugin.tgz
0f86a8a2eb5777dd639269ee424e9701d2a54ff183e14268789fe6e9dbcc8453  acme.plugin.tgz
ca55159b573494597bd591575fcab2369de8758426d149630849da0c9db2c9f2  history-sdk.tgz
c8b21def12ffbf462952425e823dbca9775fadc4d1dd65a1de12df9c72197807  acme-sdk.tgz
00b086f9e67fb6091048d9daa89a3027f623466d30c49e4501551030cea0afff  notes-sdk.tgz
a99fbe08eeb56fd74955dd6f4d5a7308173f94b0b7d5ca4f18485128bf9f7114  ef-core.tgz
22ad1f28bf4445c8f377fd6b8f1153e00e92b0cd959232a210e1691cd3df867b  ef-host.tgz
799771dbb641c2172098819fa95e4fcdfb5d2216bd18d775eb7883e83dc1041a  get-modular-core-0.9.0.tgz
85f2833cd2e21b23ab9211806b7a878e83d9d9ff2d7a422a8d74054e8b6047d4  get-modular-assembly-0.9.0.tgz
e53066c853502148f17f774389916eaeb1020a9300ad62b1410291c46cb2aab0  get-modular-resources-0.3.0.tgz
80162c7428b5991eefc41158bc17a7571a79c576d1a6c6e32c442b217dbdf3e7  fixture.json
SHA
)
# mkdir fails rather than reusing a partial or live installation.
mkdir "$APP"
cp "$HERE/c33-package.json" "$APP/package.json"
cp "$HERE/c33-workspace.yaml" "$APP/pnpm-workspace.yaml"
cp "$HERE/c33-pnpm-lock.yaml" "$APP/pnpm-lock.yaml"
mkdir "$APP/patches"
cp "$REPO/patches/@mikro-orm__core@7.2.14.patch" "$APP/patches/"
mkdir "$APP/src" "$APP/gm"
git -C "$REPO" archive 250e8154f763a43eafa1d1eda7f3520228ff7386 fixtures/notes/src | tar -xf - -C "$APP/src" --strip-components=3
git -C "$GM" archive 5303c6b73c4807de64451d2e27e0809cf8340121 tests/qualification/consumer-fixtures/projects-history/src | tar -xf - -C "$APP/gm" --strip-components=5
cp "$HERE/c33-installed.integration.ts.template" "$APP/installed.test.ts"
export TMPDIR="$PARENT/tmp" PNPM_CONFIG_STORE_DIR="$PARENT/store" npm_config_cache="$PARENT/cache/npm" XDG_CACHE_HOME="$PARENT/cache/xdg"
test -d "$TMPDIR" && test -d "$PNPM_CONFIG_STORE_DIR"
(cd "$APP" && pnpm install --offline --frozen-lockfile --ignore-scripts --ignore-pnpmfile --strict-peer-dependencies)
export EF_C33_TEST_APP="$APP" EF_C33_INPUT="$INPUT" EF_C33_GM="$GM"
node --test "$HERE/c33-installed.check.ts"
