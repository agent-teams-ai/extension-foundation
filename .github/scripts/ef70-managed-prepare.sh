#!/usr/bin/env bash
set -Eeuo pipefail
source_root="$(realpath "$1")"
test "$(git -C "$source_root" rev-parse HEAD)" = eb27d6c24fdda2951f06b000bb8f28a8169d559b
test -z "$(git -C "$source_root" status --porcelain)"
test "$("$EF70_NODE24" --version)" = "v24.22.3"
test "$("$EF70_NODE26" --version)" = "v26.12.1"
owned="$RUNNER_TEMP/ef70-prepare-$GITHUB_RUN_ID"
mkdir -m 700 "$owned"
trap '{ git -C "$source_root" rev-parse HEAD; git -C "$source_root" status --porcelain; } > "$owned/observation.txt"' EXIT
controller="$owned/controller"
mkdir -m 700 "$controller"
printf '%s\n' '{"name":"ef70-controller","private":true,"type":"module","dependencies":{"@agent-teams/docs-protocol-agent-teams":"0.8.0","corepack":"0.36.0","pnpm":"11.20.0"}}' > "$controller/package.json"
npm install --prefix "$controller" --ignore-scripts --no-audit --no-fund
resolver="$controller/node_modules/pnpm/bin/pnpm.cjs"
export AGENT_TEAMS_DOCS_UPGRADE_COREPACK_ENTRYPOINT="$controller/node_modules/corepack/dist/corepack.js"
export AGENT_TEAMS_DOCS_UPGRADE_NODE24_EXECUTABLE="$EF70_NODE24"
export AGENT_TEAMS_DOCS_UPGRADE_NODE26_EXECUTABLE="$EF70_NODE26"
cli="$controller/node_modules/@agent-teams/docs-protocol-agent-teams/dist/cli.js"
test -f "$cli" && test -f "$resolver" && test -f "$AGENT_TEAMS_DOCS_UPGRADE_COREPACK_ENTRYPOINT"
(cd "$owned" && test "$("$EF70_NODE26" "$resolver" --version)" = "11.20.0")
target="$owned/target"
mkdir -m 700 "$target"
cp -a "$source_root/package.json" "$source_root/pnpm-workspace.yaml" "$source_root/pnpm-lock.yaml" "$source_root/.npmrc" "$source_root/packages" "$target/"
"$EF70_NODE26" --input-type=module - "$target/package.json" <<'JS'
import { readFileSync, writeFileSync } from "node:fs";
const file = process.argv[2];
const manifest = JSON.parse(readFileSync(file, "utf8"));
const sourcePins = {
  "@agent-teams/docs-protocol": "0.6.2",
  "@agent-teams/docs-protocol-agent-teams": "0.3.2",
  "@agent-teams/engineering-foundation": "1.7.2",
};
for (const [name, version] of Object.entries(sourcePins)) {
  if (manifest.devDependencies?.[name] !== version) {
    throw new Error("Source package pin differs from the retained cohort: " + name);
  }
}
Object.assign(manifest.devDependencies, {
  "@agent-teams/docs-protocol": "0.6.9",
  "@agent-teams/docs-protocol-agent-teams": "0.8.0",
  "@agent-teams/engineering-foundation": "4.0.3",
});
manifest.packageManager = "pnpm@11.20.0";
writeFileSync(file, JSON.stringify(manifest, null, 2) + "\n");
JS
export pnpm_config_pm_on_fail=ignore
export pnpm_config_ignore_pnpmfile=true
export PNPM_CONFIG_IGNORE_PNPMFILE=true
(cd "$target" && "$EF70_NODE26" "$resolver" install --lockfile-only --ignore-scripts --ignore-pnpmfile --no-frozen-lockfile --strict-peer-dependencies --engine-strict)
cp "$target/pnpm-lock.yaml" "$owned/target-lock.yaml"
digest="$(sha256sum "$owned/target-lock.yaml" | cut -d ' ' -f1)"
printf 'EF70_TARGET_LOCK_SHA256=sha256:%s\n' "$digest"
"$EF70_NODE24" "$cli" upgrade --consumer "$source_root" \
  --to docs-2026-11-28-stable36 --source-generation 2 --target-generation 3 \
  --prepare --restoration-proof "$owned/restoration-proof.json" \
  --target-lockfile "$owned/target-lock.yaml" \
  --target-lockfile-sha256 "sha256:$digest" --json
