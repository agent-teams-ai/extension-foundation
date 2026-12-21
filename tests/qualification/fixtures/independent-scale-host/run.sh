#!/bin/sh
# Rebuild the exact EF source slice, then install only into a disposable TEST root.
set -eu
fixture_dir=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
repo_dir=$(git -C "$fixture_dir" rev-parse --show-toplevel)
node_bin=${NODE_BIN:-node}
npm_bin=${NPM_BIN:-npm}
tsc_bin=${TSC_BIN:-"$repo_dir/node_modules/typescript/bin/tsc"}
node_version=$("$node_bin" --version)
case "$node_version" in v26.12.1|v24.22.3) ;; *) printf 'unsupported Node: %s\n' "$node_version" >&2; exit 1 ;; esac
[ -f "$tsc_bin" ] || { printf 'missing TypeScript compiler: %s\n' "$tsc_bin" >&2; exit 1; }
"$node_bin" "$tsc_bin" --version | grep -Fx 'Version 7.0.2' >/dev/null
# The installed archive receipt and lock describe this exact source. Requalify changed inputs.
git -C "$repo_dir" diff --quiet b5ede37ed5b3158d3a7b4776e233fc9e6591819c -- packages/core/src packages/core/package.json packages/core/CHANGELOG.md || {
  printf '%s\n' 'EF Core changed from the recorded source; requalify the fixture and lock.' >&2; exit 1;
}
work=$(mktemp -d "${TMPDIR:-/tmp}/ef-gm-lmu-independent-XXXXXXXX")
success=0
cleanup() { if [ "$success" -eq 1 ]; then rm -rf -- "$work"; else printf 'Retained failed TEST root: %s\n' "$work" >&2; fi; }
trap cleanup EXIT
trap 'exit 1' HUP INT TERM
mkdir -p "$work/packages/core"
cp -R "$repo_dir/packages/core/src" "$work/packages/core/src"
cp "$repo_dir/packages/core/package.json" "$repo_dir/packages/core/CHANGELOG.md" "$work/packages/core/"
cp "$fixture_dir/package.json" "$fixture_dir/package-lock.json" "$fixture_dir/host.mjs" "$work/"
cp "$repo_dir/tests/fixtures/packaged-artifact/vendor/live-module-updates-0.5.0.tgz" "$work/"
cd "$work"
"$node_bin" "$tsc_bin" --ignoreConfig --target es2022 --module nodenext --moduleResolution nodenext --strict --skipLibCheck false --declaration --rewriteRelativeImportExtensions --rootDir packages/core/src --outDir packages/core/dist packages/core/src/index.ts
"$npm_bin" pack ./packages/core --ignore-scripts --pack-destination . --quiet
"$npm_bin" ci --ignore-scripts --legacy-peer-deps --no-audit --no-fund
"$node_bin" host.mjs
success=1
