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
work=$(mktemp -d "${TMPDIR:-/tmp}/ef-gm-lmu-independent-XXXXXXXX")
success=0
cleanup() { if [ "$success" -eq 1 ]; then rm -rf -- "$work"; else printf 'Retained failed TEST root: %s\n' "$work" >&2; fi; }
trap cleanup EXIT
trap 'exit 1' HUP INT TERM
mkdir -p "$work/packages/core"
cp -R "$repo_dir/packages/core/src" "$work/packages/core/src"
cp "$repo_dir/packages/core/package.json" "$repo_dir/packages/core/CHANGELOG.md" "$repo_dir/packages/core/README.md" "$repo_dir/packages/core/LICENSE" "$work/packages/core/"
# The source slice is compiled before the locked install: it reads the reviewed dependencies of core from the checkout.
ln -s "$repo_dir/packages/core/node_modules" "$work/packages/core/node_modules"
cp "$fixture_dir/package.install.json" "$work/package.json"
cp "$fixture_dir/package-lock.json" "$fixture_dir/host.mjs" "$work/"
cp "$repo_dir/tests/fixtures/packaged-artifact/vendor/live-module-updates-0.5.0.tgz" "$work/"
cd "$work"
# No operator npm configuration, environment credentials, or shared npm cache.
: > "$work/user.npmrc"
: > "$work/global.npmrc"
npm_clean() {
  env -i PATH="$PATH" npm_config_cache="$work/npm-cache" \
    npm_config_userconfig="$work/user.npmrc" npm_config_globalconfig="$work/global.npmrc" \
    "$npm_bin" "$@"
}
"$node_bin" "$tsc_bin" --ignoreConfig --target es2024 --module nodenext --moduleResolution nodenext --strict --skipLibCheck false --declaration --rewriteRelativeImportExtensions --rootDir packages/core/src --outDir packages/core/dist packages/core/src/index.ts
npm_clean pack ./packages/core --ignore-scripts --pack-destination . --quiet
# The Core package is the candidate just built from this checkout. Keep every
# other package's locked integrity unchanged, and bind this exact local archive.
# The archive name follows the Core version, so update it in the disposable copy.
"$node_bin" -e '
  const fs = require("node:fs"); const crypto = require("node:crypto");
  const version = JSON.parse(fs.readFileSync("packages/core/package.json", "utf8")).version;
  const name = "extension-foundation-core-" + version + ".tgz";
  const bytes = fs.readFileSync(name); const lock = JSON.parse(fs.readFileSync("package-lock.json", "utf8"));
  const manifest = JSON.parse(fs.readFileSync("package.json", "utf8"));
  const item = lock.packages["node_modules/@extension-foundation/core"];
  if (!item || !item.resolved.startsWith("file:extension-foundation-core-")) throw new Error("unexpected core lock identity");
  manifest.dependencies["@extension-foundation/core"] = "file:" + name;
  lock.packages[""].dependencies["@extension-foundation/core"] = "file:" + name;
  item.version = version;
  item.resolved = "file:" + name;
  fs.writeFileSync("package.json", JSON.stringify(manifest, null, 2) + "\n");
  item.integrity = "sha512-" + crypto.createHash("sha512").update(bytes).digest("base64");
  fs.writeFileSync("package-lock.json", JSON.stringify(lock, null, 2) + "\n");
  process.stdout.write("candidateCoreSha256=" + crypto.createHash("sha256").update(bytes).digest("hex") + "\n");
'
npm_clean ci --ignore-scripts --no-audit --no-fund
"$node_bin" host.mjs
success=1
