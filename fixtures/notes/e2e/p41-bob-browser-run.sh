#!/bin/sh
# One partial TEST engine, in a disposable EF-owned scratch. No installer or download.
set -eu
: "${EF_P41_APP:?set absolute installed TEST app}"
: "${EF_P41_INPUT:?set absolute archived input directory}"
: "${EF_P41_SCRATCH:?set absolute private EF scratch}"
: "${PLAYWRIGHT_BROWSERS_PATH:?set private pinned browser cache}"
case "$EF_P41_APP:$EF_P41_INPUT:$EF_P41_SCRATCH:$PLAYWRIGHT_BROWSERS_PATH" in /*:/*:/*:/*) ;; *) echo 'p41-absolute-paths-required' >&2; exit 1;; esac
case "$EF_P41_SCRATCH" in /srv/workers/adhoc/iliya/ef-p41-*) ;; *) echo 'p41-owned-scratch-required' >&2; exit 1;; esac
case "$PLAYWRIGHT_BROWSERS_PATH" in "$EF_P41_SCRATCH"/*) ;; *) echo 'p41-private-browser-cache-required' >&2; exit 1;; esac
: "${EF_KIT_BROWSER:=firefox}"
test "$EF_KIT_BROWSER" = firefox
test "$(node --version)" = v26.12.1
test "$(node -e 'console.log(require(process.argv[1]).version)' "$EF_P41_APP/node_modules/playwright/package.json")" = 1.65.1
test "$(node -e 'console.log(require(process.argv[1]).version)' "$EF_P41_APP/node_modules/ws/package.json")" = 8.23.4
BROWSER="$PLAYWRIGHT_BROWSERS_PATH/firefox-1572/firefox/firefox"
printf '%s  %s\n' e6310be5c0676269cd7361da247d52687fd2ea5c0edd739d201525350e7859f1 "$BROWSER" | sha256sum -c -
(
 cd "$EF_P41_INPUT"
 sha256sum -c <<'SHA'
d44a0815664d570cf12f46d0426e7005e68c269fc94655f79a9ded63ca1abaa0  ef-host.tgz
a99fbe08eeb56fd74955dd6f4d5a7308173f94b0b7d5ca4f18485128bf9f7114  ef-core.tgz
d808924ee5c3af8d5a70acdc40317a9da11948aa79cb709eeaed42ee0b14b750  bob.plugin.tgz
0f86a8a2eb5777dd639269ee424e9701d2a54ff183e14268789fe6e9dbcc8453  acme.plugin.tgz
ca55159b573494597bd591575fcab2369de8758426d149630849da0c9db2c9f2  history-sdk.tgz
c8b21def12ffbf462952425e823dbca9775fadc4d1dd65a1de12df9c72197807  acme-sdk.tgz
6905780925da3b33a5bf72ca7d46abc22fd4e3368447eb888f3e7044ea169677  notes-sdk.tgz
b7f110b6e731b7e7799754b8826f0d1cd661becde3ac6240d9594d4b08448e0d  hana-desk.tgz
28af90220718db68f400362dfb081302631803ea37401ebf0c8e1d61326ff63f  gm-node-core.tgz
bd57876e0db36776306764bad83717f615f0c1d2ac81ac6f8c3c1a008f228ede  gm-node-assembly.tgz
aab43a315247050ac2315913bdbcbce6304196265b940d367d86042810266a7b  gm-node-resources.tgz
80162c7428b5991eefc41158bc17a7571a79c576d1a6c6e32c442b217dbdf3e7  fixture.json
SHA
)
printf '%s  %s\n' 36b3b03b78b9fb283af82a07fc097a2609cddb05f747066a127e4758aa7af373 "$EF_P41_INPUT/p41-app-source.sha256" | sha256sum -c -
(cd "$EF_P41_APP" && sha256sum -c "$EF_P41_INPUT/p41-app-source.sha256")
printf '%s  %s\n' 09aaf1062b5ae7b9b88298ee01f13bfb52c26ac6901f76e6e360498e16b3acc3 "$EF_P41_INPUT/gm-810.sha256" | sha256sum -c -
(cd "$EF_P41_APP/gm" && sha256sum -c "$EF_P41_INPUT/gm-810.sha256")
mkdir "$EF_P41_SCRATCH/parity"
while IFS=' ' read -r archive package; do
 directory="$EF_P41_SCRATCH/parity/$archive"
 mkdir "$directory"
 tar -xzf "$EF_P41_INPUT/$archive" -C "$directory"
 diff -qr -x node_modules "$directory/package" "$EF_P41_APP/node_modules/$package"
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
export EF_P41_APP EF_P41_INPUT EF_KIT_BROWSER PLAYWRIGHT_BROWSERS_PATH
export TMPDIR="$EF_P41_SCRATCH/tmp"
test -d "$TMPDIR"
cd "$EF_P41_APP"
printf '%s  %s\n' 06ada0f9a7a122c216f04e51157ad7a11b082399e474a5a2f379d2e4c398885f p41-bob-browser.test.ts | sha256sum -c -
exec node --test p41-bob-browser.test.ts
