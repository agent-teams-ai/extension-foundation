#!/usr/bin/env bash
# Disposable one-window, fresh-profile TEST only; reconnect/restart are unsupported.
# Put the pinned archives/fixture in PARENT/input and the reviewed 11-file portable
# renderer in PARENT/desktop-out; the checks below name every required input.
# Supply a qualified Electron 45.5.0 executable and its independently verified SHA.
# On Linux supply a sandbox-capable display (for example, invoke through xvfb-run).
# A prefilled private pnpm store and private TMPDIR are required; no network is used.
set -euo pipefail
: "${EF_C33_PARENT:?absolute fresh TEST parent with input/ and desktop-out/}"
: "${EF_C33_GM:?absolute exact GM checkout}"
: "${EF_ELECTRON_PATH:?absolute qualified Electron executable}"
: "${EF_ELECTRON_SHA256:?SHA-256 of the qualified executable}"
: "${TMPDIR:?absolute private temporary directory}"
for path in "$EF_C33_PARENT" "$EF_C33_GM" "$EF_ELECTRON_PATH" "$TMPDIR"; do
  case "$path" in /*) ;; *) echo 'absolute TEST paths required' >&2; exit 1;; esac
done
HERE=$(CDPATH='' cd -- "$(dirname -- "$0")" && pwd -P)
REPO=$(git -C "$HERE" rev-parse --show-toplevel)
PARENT=$(CDPATH='' cd -- "$EF_C33_PARENT" && pwd -P)
GM=$(CDPATH='' cd -- "$EF_C33_GM" && pwd -P)
INPUT="$PARENT/input"
APP="$PARENT/app-electron"
test "$(pnpm --version)" = 11.20.0
case "$(node --version)" in v26.12.1|v26.15.1) ;; *) echo 'pinned Node required' >&2; exit 1;; esac
test "$(git -C "$GM" rev-parse HEAD)" = 81093164c9743604c1a54bf3414bdb446d23f951
test "$(git -C "$GM" rev-parse HEAD:tests/qualification/consumer-fixtures/projects-history/src)" = 843bf1abc95b910b0ae4186ab3e0aeeba2f8c1ab
git -C "$GM" diff --quiet HEAD -- tests/qualification/consumer-fixtures/projects-history/src
git -C "$REPO" cat-file -e '72c13b819a65d32f24258d13027e1a5f547a7736^{commit}'
(
 cd "$HERE"
 shasum -a 256 -c <<'SHA'
a73ae93d25ccbee5af7bf92ee853dc0ffa1d975de75c46d53cef2318e8127d86  c33-electron.test.ts.template
405b5ae23d0cbb9a588910e36e44cefce583c750eddca967136993514cd5a31e  c33-once-oracle.py
f81493ef8dc8a5d6e29117366bb6dc64d38c5690bf439da139f8a522d8c46ce1  c33-desktop-harness.ts.template
6250b923f6e6a8f7427cecadd14da60a4a91ac537cac575c013e6005270c296a  c33-electron-pnpm-lock.yaml
4ff1b8f52df157698e4e4c159686bc62677b2d8ab83d1fcf167d4bfbe877d3d0  c33-electron-package.json
d5d900267681f9e90e1fc02f3b5551e461b3f58902f5bfc6e95e481bdf4d2a9f  c33-electron-workspace.yaml
ffe7bc2d72d60af92a7dbccbaefe5d2a305bb02e6fdae05c9572c45d4985909f  c33-renderer-setup.ts
377bcffb9f23e688c0580c941a32fc5fed4683c895b5845bbd29318be7b81924  c33-electron-child.ts.template
7aa8ba18981c50783a9683773081091d382fe344a0bf997c3814cf288cd95978  c33-electron-wiring.ts
dc67978a8081404d3504aadea76f7793687f9bc1e952e35208c62d971d3b2164  asset-owner.ts
b4ac6cbacf9f06aaa4710343700d1a9f32cb07c62686f66fc70ea8687da63e92  c33-electron-desktop.sha256
SHA
)
(
 cd "$INPUT"
 shasum -a 256 -c <<'SHA'
d808924ee5c3af8d5a70acdc40317a9da11948aa79cb709eeaed42ee0b14b750  bob.plugin.tgz
0f86a8a2eb5777dd639269ee424e9701d2a54ff183e14268789fe6e9dbcc8453  acme.plugin.tgz
ca55159b573494597bd591575fcab2369de8758426d149630849da0c9db2c9f2  history-sdk.tgz
c8b21def12ffbf462952425e823dbca9775fadc4d1dd65a1de12df9c72197807  acme-sdk.tgz
6905780925da3b33a5bf72ca7d46abc22fd4e3368447eb888f3e7044ea169677  notes-sdk.tgz
a99fbe08eeb56fd74955dd6f4d5a7308173f94b0b7d5ca4f18485128bf9f7114  ef-core.tgz
d44a0815664d570cf12f46d0426e7005e68c269fc94655f79a9ded63ca1abaa0  ef-host.tgz
b7f110b6e731b7e7799754b8826f0d1cd661becde3ac6240d9594d4b08448e0d  hana-desk.tgz
28af90220718db68f400362dfb081302631803ea37401ebf0c8e1d61326ff63f  gm-node-core.tgz
bd57876e0db36776306764bad83717f615f0c1d2ac81ac6f8c3c1a008f228ede  gm-node-assembly.tgz
aab43a315247050ac2315913bdbcbce6304196265b940d367d86042810266a7b  gm-node-resources.tgz
80162c7428b5991eefc41158bc17a7571a79c576d1a6c6e32c442b217dbdf3e7  fixture.json
SHA
)
printf '%s  %s\n' "$EF_ELECTRON_SHA256" "$EF_ELECTRON_PATH" | shasum -a 256 -c -
(
 cd "$PARENT/desktop-out"
 shasum -a 256 -c "$HERE/c33-electron-desktop.sha256"
 test "$(find . -type f | wc -l | tr -d ' ')" = 11
)
mkdir "$APP"
cp "$HERE/c33-electron-package.json" "$APP/package.json"
cp "$HERE/c33-electron-workspace.yaml" "$APP/pnpm-workspace.yaml"
cp "$HERE/c33-electron-pnpm-lock.yaml" "$APP/pnpm-lock.yaml"
mkdir "$APP/patches" "$APP/gm" "$APP/e2e"
git -C "$REPO" archive 72c13b819a65d32f24258d13027e1a5f547a7736 fixtures/notes/src fixtures/notes/desktop | tar -xf - -C "$APP" --strip-components=2
git -C "$REPO" show 72c13b819a65d32f24258d13027e1a5f547a7736:patches/@mikro-orm__core@7.2.14.patch > "$APP/patches/@mikro-orm__core@7.2.14.patch"
git -C "$GM" archive 81093164c9743604c1a54bf3414bdb446d23f951 tests/qualification/consumer-fixtures/projects-history/src | tar -xf - -C "$APP/gm" --strip-components=5
(cd "$APP" && pnpm install --offline --frozen-lockfile --ignore-scripts --ignore-pnpmfile --strict-peer-dependencies)
mkdir "$PARENT/parity-electron"
while IFS=' ' read -r archive package; do
  directory="$PARENT/parity-electron/$archive"
  mkdir "$directory"
  tar -xzf "$INPUT/$archive" -C "$directory"
  diff -qr -x node_modules "$directory/package" "$APP/node_modules/$package"
done <<'PACKAGES'
ef-core.tgz @extension-foundation/core
ef-host.tgz @extension-foundation/host
hana-desk.tgz @hana/desk
notes-sdk.tgz @notes/app-contract
history-sdk.tgz @test/projects-history-contract
acme-sdk.tgz @acme/projects-contract
gm-node-core.tgz @get-modular/core
gm-node-assembly.tgz @get-modular/assembly
gm-node-resources.tgz @get-modular/resources
PACKAGES
node "$HERE/c33-renderer-setup.ts" "$APP" "$INPUT/bob.plugin.tgz"
cp -R "$PARENT/desktop-out" "$APP/desktop/out"
cp "$HERE/c33-desktop-harness.ts.template" "$APP/e2e/desktop-harness.ts"
git -C "$REPO" show 72c13b819a65d32f24258d13027e1a5f547a7736:fixtures/notes/e2e/desktop-document.ts > "$APP/e2e/desktop-document.ts"
cp "$HERE/c33-electron.test.ts.template" "$APP/c33-electron.test.ts"
cp "$HERE/c33-once-oracle.py" "$APP/c33-once-oracle.py"
export EF_C33_TEST_APP="$APP" EF_C33_INPUT="$INPUT"
node --test "$APP/c33-electron.test.ts"
