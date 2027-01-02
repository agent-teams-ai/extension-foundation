#!/bin/sh
# Prepare-only synthetic P4.3 inputs. Never starts Host, PostgreSQL, or the pair.
set -eu
umask 077
: "${P43_PARENT:?absolute private parent with input/, store/ and tmp/ required}"
: "${P43_GM:?absolute pinned GM checkout required}"
case "$P43_PARENT:$P43_GM" in /*:/*) ;; *) echo 'p43-absolute-path-required' >&2; exit 1;; esac
here=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd -P)
repo=$(CDPATH= cd -- "$here/../../.." && pwd -P)
parent=$(CDPATH= cd -- "$P43_PARENT" && pwd -P)
gm=$(CDPATH= cd -- "$P43_GM" && pwd -P)
input="$parent/input"
test "$parent" = "$P43_PARENT"
for dir in "$parent" "$input" "$parent/store" "$parent/tmp" "$parent/cache" "$parent/cache/npm" "$parent/cache/xdg"; do
  test ! -L "$dir" && test "$(realpath "$dir")" = "$dir"
  test "$(stat -c '%u:%a:%F' "$dir")" = "$(id -u):700:directory"
done
test "$(node --version)" = v26.12.1
test "$(pnpm --version)" = 11.20.0
test "$(uname -s):$(uname -m)" = Linux:x86_64
test -d "$parent/store" && test -d "$parent/tmp"
test "$(git -C "$gm" rev-parse HEAD)" = 81093164c9743604c1a54bf3414bdb446d23f951
test "$(git -C "$gm" rev-parse HEAD:tests/qualification/consumer-fixtures/projects-history/src)" = 843bf1abc95b910b0ae4186ab3e0aeeba2f8c1ab
test "$(git -C "$gm" rev-parse HEAD:packages/assembly)" = 7221799d4a59accb9c3b66052063f6e75fd2139c
git -C "$gm" diff --quiet HEAD -- tests/qualification/consumer-fixtures/projects-history/src packages/assembly
# The 93e cohort is TEST-only and must be selected explicitly.
case "${P43_HOST93E:-0}" in 0|1) ;; *) echo 'p43-host-option-invalid' >&2; exit 1;; esac
if test "${P43_HOST93E:-0}" = 1; then
  host_sha=93e02cc9e9c106f5b80424faa670b48eb3aa44afc53ef66756729c4866030d55
  printf '%s  %s\n' 420fe202c990588ad7802b136b61c6902473ba2512ea86a6575a94096eb2f828 "$here/p43-inputs/workspace/p7-project.patch" | sha256sum -c
  (cd "$repo" && sha256sum -c <<'SHA'
84c84c1c474ff0d545eaf44d9bad639fb5deea77188a1e2ec9e54b626d6fad34  tests/fixtures/packaged-artifact/project-kit-profile.ts
9ed79a79764d6d950145c31417a0c727e8573253455e2059ceb3b5d65a65814b  tests/fixtures/packaged-artifact/title-kit-profile.ts
SHA
  )
else
  host_sha=a07e7d119639a0c8dae4817c67d29f2b2e1ecd038104e6212a2a841758744c65
fi
printf '%s  %s\n' "$host_sha" "$input/ef-host.tgz" | sha256sum -c
(cd "$input" && sha256sum -c <<'SHA'
d808924ee5c3af8d5a70acdc40317a9da11948aa79cb709eeaed42ee0b14b750  bob.plugin.tgz
0f86a8a2eb5777dd639269ee424e9701d2a54ff183e14268789fe6e9dbcc8453  acme.plugin.tgz
ca55159b573494597bd591575fcab2369de8758426d149630849da0c9db2c9f2  history-sdk.tgz
c8b21def12ffbf462952425e823dbca9775fadc4d1dd65a1de12df9c72197807  acme-sdk.tgz
00b086f9e67fb6091048d9daa89a3027f623466d30c49e4501551030cea0afff  notes-sdk.tgz
f629840a7444a90f0dbde23fb083356d9006b491e7f5d8407545d8d0996e1b76  ef-core.tgz
28af90220718db68f400362dfb081302631803ea37401ebf0c8e1d61326ff63f  gm-node-core.tgz
bd57876e0db36776306764bad83717f615f0c1d2ac81ac6f8c3c1a008f228ede  gm-node-assembly.tgz
aab43a315247050ac2315913bdbcbce6304196265b940d367d86042810266a7b  gm-node-resources.tgz
80162c7428b5991eefc41158bc17a7571a79c576d1a6c6e32c442b217dbdf3e7  fixture.json
SHA
)
# Optional exact publication fixture: inputs are supplied privately, never rebuilt.
case "${P43_PREPARE_PUBLICATION:-0}" in 0|1) ;; *) echo 'p43-publication-option-invalid' >&2; exit 1;; esac
if test "${P43_HOST93E:-0}" = 1 && test "${P43_PREPARE_PUBLICATION:-0}" = 1; then
  echo 'p43-publication-host-incompatible' >&2; exit 1
fi
if test "${P43_PREPARE_PUBLICATION:-0}" = 1; then
  node - "$here/publication-inputs.json" "$input" "$here/join-publication.test.ts.fixture" <<'NODE'
const { readFileSync } = require('node:fs')
const { createHash } = require('node:crypto')
const { join } = require('node:path')
const [manifest, input, fixture] = process.argv.slice(2)
const pins = JSON.parse(readFileSync(manifest, 'utf8'))
for (const [path, expected] of [[join(input, 'A.tgz'), pins.archives['A.tgz']], [join(input, 'B.tgz'), pins.archives['B.tgz']], [fixture, pins.prepared['join-publication.test.ts']]]) {
  if (!/^[a-f0-9]{64}$/.test(expected) || createHash('sha256').update(readFileSync(path)).digest('hex') !== expected) {
    throw new Error('p43-publication-input-mismatch')
  }
}
NODE
fi
(cd "$here" && sha256sum -c <<'SHA'
9db92a0ebe938cfe3666d0a06ce8d0f6656fb14a4650e991571de1aff5df92fc  p43-inputs/notes/package.json.template
51f7eae78f293ff55c51ba6c9009bd2aca4d0851ac16bbd143be6b01fda9574d  p43-inputs/notes/pnpm-lock.yaml
6a037b42e58cdd0fa366008dc2be51ceeac30b8a6267c14653978cc2775b6945  p43-inputs/notes/pnpm-workspace.yaml
dfcc4db5d8dd34e008c265804b5ab2c99e4010e3bc80a8431837efd92222541d  p43-inputs/workspace/package.json.template
c4ec7b567dcf7566e3b0bceac924c253cdb60af63d2740f8fbdb927f4d899be4  p43-inputs/workspace/pnpm-lock.yaml
6a037b42e58cdd0fa366008dc2be51ceeac30b8a6267c14653978cc2775b6945  p43-inputs/workspace/pnpm-workspace.yaml
a7923f46a2521c4bf53d10e43c57017c2bf57daa33da5bd56add88ea9826d1cc  paired-child.ts.fixture
d219737f6cc43537a0e26a984ecdbf5a75f868e3b71d7eceb2d6ae2abc48ec0a  p43-supervisor.mjs.template
SHA
)
(cd "$repo" && sha256sum -c <<'SHA'
35c1a2d9b1e376095e68b39aa4b4ca79b670897a99ccc50cda56754cb26e7b8d  fixtures/notes/e2e/p43-notes-owner.ts.template
dc67978a8081404d3504aadea76f7793687f9bc1e952e35208c62d971d3b2164  fixtures/notes/e2e/asset-owner.ts
81255e7fc109cab36f722b18d63a6be0c1e7a6ccd507da1e8429289ad40e2555  fixtures/workspace/test/contracts.ts.fixture
aba5c4714828dbb48bc5bb6bdc4313bd07059212f9ae4760abd3da15cd857392  fixtures/workspace/src/plugin-storage.ts
fa7fa6d837603ef21fcbf5eb37ea349422ea507022ec2da9b94b93417d056ef4  fixtures/workspace/src/application.ts
f5aebae5a28728934b1edbd1f9e4f2ae04333a1a599b94a7b1d32c5a612c8b1e  fixtures/workspace/src/application-data.ts
c3aca6393f388d3e18df476fae239a3cc806478427d76fb67162d748798bab7c  fixtures/workspace/src/application-policy.ts
95dc18251d64b901a957fe648409e9e393aff42d0b4d3806ab8c2841d926ab46  fixtures/workspace/src/verified-loader.ts
dba0fb9d2390e35b299d69222103c67b1ae9060d3d5c6ebe30acd7e25ce50a8d  tests/qualification/artifact/workspace-paired-channel.ts
88bdb65f364ad05c29b950cf093bb9adda76cebca1f8705626de9d699dbcbd86  tests/qualification/artifact/workspace-paired-owner.ts
SHA
)
# Refuse any existing output, including a partial earlier preparation.
test ! -e "$parent/notes-app" && test ! -L "$parent/notes-app"
test ! -e "$parent/workspace-app" && test ! -L "$parent/workspace-app"
test ! -e "$parent/p43-supervisor.mjs" && test ! -L "$parent/p43-supervisor.mjs"
mkdir -m 700 "$parent/notes-app" "$parent/workspace-app"
export TMPDIR="$parent/tmp" PNPM_CONFIG_STORE_DIR="$parent/store" npm_config_cache="$parent/cache/npm" XDG_CACHE_HOME="$parent/cache/xdg"
for role in notes workspace; do
  app="$parent/$role-app"
  cp "$here/p43-inputs/$role/package.json.template" "$app/package.json"
  cp "$here/p43-inputs/$role/pnpm-lock.yaml" "$app/pnpm-lock.yaml"
  if test "${P43_HOST93E:-0}" = 1; then
    node - "$app/pnpm-lock.yaml" "$role" <<'NODE'
const { readFileSync, writeFileSync } = require('node:fs')
const { createHash } = require('node:crypto')
const [path, role] = process.argv.slice(2)
const old = 'sha512-27kZRDIJ4Ra7xNOXSmRlpTjvtEjIRXGGUIRzGFhe0P8BCIXqlMY+XK4xApeT/1vvw3SOdUfjhlmu+62daVslYQ=='
const replacement = 'sha512-Kg6Aeb9jUXJmdyhiRMerBSnkfjg6t58RiVSsyxdLePx5XFDYkHMPr3UBgyoNm/60KEQp/X3OnuetDjPsFjum+g=='
const original = readFileSync(path, 'utf8')
if (original.split(old).length !== 2) throw new Error('p43-host-lock-input-mismatch')
const updated = original.replace(old, replacement)
const expected = { notes: '5b12ed142c64bdfcede785e560dd7ffe720f51aec82a8f3a2348a966618bc6d0', workspace: '49d37dd8fde2d745b43468358838d11e83d9763aeb93b5a16017b947bd1fe09c' }[role]
if (!expected || createHash('sha256').update(updated).digest('hex') !== expected) throw new Error('p43-host-lock-output-mismatch')
writeFileSync(path, updated)
NODE
  fi
  cp "$here/p43-inputs/$role/pnpm-workspace.yaml" "$app/pnpm-workspace.yaml"
  mkdir "$app/patches" "$app/gm"
  git -C "$repo" show 457f4419a07c66b1be5f975bdc6eb132b597b081:patches/@mikro-orm__core@7.2.14.patch > "$app/patches/@mikro-orm__core@7.2.14.patch"
  git -C "$gm" archive 81093164c9743604c1a54bf3414bdb446d23f951 tests/qualification/consumer-fixtures/projects-history/src | tar -xf - -C "$app/gm" --strip-components=5
  if test "$role" = notes; then
    mkdir "$app/src" "$app/e2e"
    git -C "$repo" archive 457f4419a07c66b1be5f975bdc6eb132b597b081 fixtures/notes/src | tar -xf - -C "$app/src" --strip-components=3
    cp "$repo/fixtures/notes/e2e/p43-notes-owner.ts.template" "$app/p43-notes-owner.ts"
    cp "$repo/fixtures/notes/e2e/asset-owner.ts" "$app/e2e/asset-owner.ts"
    (cd "$app/src" && printf '%s  %s\n' 2e3c3a26d9c7b2882dda91c906b1cb63366d598548436ac036b85245207ac930 application.ts | sha256sum -c)
  else
    mkdir "$app/workspace"
    cp "$here/paired-child.ts.fixture" "$app/paired-child.ts"
    if test "${P43_HOST93E:-0}" = 1; then
      (cd "$app" && patch --batch --forward -p0 < "$here/p43-inputs/workspace/p7-project.patch")
      printf '%s  %s\n' 11ef20f1dca930c3335bfa8e57ff175a4f00342ba3d00d935aacdb949acfaa84 "$app/paired-child.ts" | sha256sum -c
    fi
    cp "$here/contracts.ts.fixture" "$app/contracts.ts"
    if test "${P43_PREPARE_PUBLICATION:-0}" = 1; then
      cp "$here/join-publication.test.ts.fixture" "$app/join-publication.test.ts"
    fi
    cp "$repo/tests/qualification/artifact/workspace-paired-channel.ts" "$app/paired-channel.ts"
    for source in application.ts application-data.ts application-policy.ts plugin-storage.ts verified-loader.ts; do
      cp "$repo/fixtures/workspace/src/$source" "$app/workspace/$source"
    done
  fi
  (cd "$app" && pnpm install --offline --frozen-lockfile --ignore-scripts --ignore-pnpmfile --strict-peer-dependencies)
  # pnpm's local file packages must be the exact archives; workspace links are not accepted.
  verify=$(mktemp -d "$parent/tmp/p43-verify.XXXXXXXX")
  trap 'rm -rf -- "$verify"' EXIT HUP INT TERM
  for pair in '@extension-foundation/core:ef-core.tgz' '@extension-foundation/host:ef-host.tgz' '@get-modular/assembly:gm-node-assembly.tgz' '@get-modular/core:gm-node-core.tgz' '@get-modular/resources:gm-node-resources.tgz' '@test/projects-history-contract:history-sdk.tgz' '@acme/projects-contract:acme-sdk.tgz' '@notes/app-contract:notes-sdk.tgz'; do
    name=${pair%:*}; archive=${pair#*:}
    installed=$(realpath "$app/node_modules/$name")
    case "$installed" in "$app/node_modules/.pnpm/"*) ;; *) echo 'p43-package-outside-install' >&2; exit 1;; esac
    mkdir "$verify/unpacked"
    tar -xzf "$input/$archive" -C "$verify/unpacked"
    diff -qr --exclude=node_modules "$verify/unpacked/package" "$installed"
    rm -rf -- "$verify/unpacked"
  done
  rm -rf -- "$verify"
  trap - EXIT HUP INT TERM
  printf '%s  %s\n' 1a03a2916dd210925f8a074d460f0f7a2a28b1aeed2a1c3e2bf1a3b0322276cf "$app/node_modules/.pnpm/better-sqlite3@13.2.0/node_modules/better-sqlite3/prebuilds/linux-x64.node" | sha256sum -c
done
cp "$here/p43-supervisor.mjs.template" "$parent/p43-supervisor.mjs"
printf '%s\n' 'P4.3 TEST apps prepared; no Host or pair was started.'
