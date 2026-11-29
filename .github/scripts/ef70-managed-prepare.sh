#!/usr/bin/env bash
set -Eeuo pipefail
test "$#" -eq 3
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
printf '%s\n' '{"name":"ef70-controller","private":true,"type":"module","dependencies":{"@agent-teams/docs-protocol-agent-teams":"0.8.0","corepack":"0.36.0","pnpm":"11.20.0","pnpm-source":"npm:pnpm@11.18.0"}}' > "$controller/package.json"
npm install --prefix "$controller" --ignore-scripts --no-audit --no-fund
resolver="$controller/node_modules/pnpm/bin/pnpm.cjs"
export AGENT_TEAMS_DOCS_UPGRADE_COREPACK_ENTRYPOINT="$controller/node_modules/corepack/dist/corepack.js"
export AGENT_TEAMS_DOCS_UPGRADE_NODE24_EXECUTABLE="$EF70_NODE24"
export AGENT_TEAMS_DOCS_UPGRADE_NODE26_EXECUTABLE="$EF70_NODE26"
cli="$controller/node_modules/@agent-teams/docs-protocol-agent-teams/dist/cli.js"
test -f "$cli" && test -f "$resolver" && test -f "$AGENT_TEAMS_DOCS_UPGRADE_COREPACK_ENTRYPOINT"
(cd "$owned" && test "$("$EF70_NODE26" "$resolver" --version)" = "11.20.0")
sourceManager="$controller/node_modules/pnpm-source/bin/pnpm.cjs"
test -f "$sourceManager"
(
  cd "$source_root"
  test "$("$EF70_NODE24" "$sourceManager" --version)" = "11.18.0"
  "$EF70_NODE24" "$sourceManager" install --frozen-lockfile --prefer-offline \
    --ignore-scripts --ignore-pnpmfile --engine-strict --strict-peer-dependencies
)
# Source store is now legitimately warm; later RESTORE stays frozen and OFFLINE.
git -C "$source_root" diff --exit-code
printf 'EF70_SOURCE_PNPM_11_18_OFFLINE_STORE_WARM\n'
central_root="$(realpath "$2")"
producer_root="$(realpath "$3")"
test "$(git -C "$central_root" rev-parse HEAD)" = 14a30449f4dc9736fd680b62aa3ea86567cc10e5
test "$(git -C "$producer_root" rev-parse HEAD)" = 609046eed305ead920287e08ba217aebf283da6c
# Only disposable untracked symlinks to the one verified controller dependency set.
# No tracked source, Central authority, or source lock bytes are edited.
ln -s "$controller/node_modules" "$producer_root/node_modules"
ln -s "$controller/node_modules" "$central_root/node_modules"
"$EF70_NODE26" "$producer_root/tools/ef70-managed-campaign/compose-selected-lock.ts" \
  "$source_root" "$central_root" docs-2026-11-28-stable36 "$owned/composed"
cp "$owned/composed/pnpm-lock.yaml" "$owned/target-lock.yaml"
"$EF70_NODE26" --input-type=module - "$owned/composed/composition.json" <<'JS'
import { readFileSync } from "node:fs";
const result=JSON.parse(readFileSync(process.argv[2],"utf8"));
if(result.status!=="constructed-and-central-closure-compared; public-controller-acceptance-and-frozen-install-pending"||
  result.registeredClosureDigest!==result.observedClosureDigest||
  result.foreignImportersAndSettingsPreserved!==true||result.commentsPreserved!==true) {
  throw new Error("Official selected lock composition was not qualified");
}
JS
digest="$(sha256sum "$owned/target-lock.yaml" | cut -d ' ' -f1)"
printf 'EF70_TARGET_LOCK_SHA256=sha256:%s\n' "$digest"
"$EF70_NODE24" "$cli" upgrade --consumer "$source_root" \
  --to docs-2026-11-28-stable36 --source-generation 2 --target-generation 3 \
  --prepare --restoration-proof "$owned/restoration-proof.json" \
  --target-lockfile "$owned/target-lock.yaml" \
  --target-lockfile-sha256 "sha256:$digest" --json
# The source checkout is intentionally disposable; the original EF PR branch,
# protected main and live H1 source are never written by this workflow.
preparation="$owned/restoration-proof.json.prepared"
test -s "$preparation"
expect="sha256:$(sha256sum "$preparation" | cut -d ' ' -f1)"
"$EF70_NODE24" "$cli" finalize --consumer "$source_root" \
  --from docs-2026-10-03-stable31 --to docs-2026-11-28-stable36 \
  --source-generation 2 --target-generation 3 \
  --preparation "$preparation" --expect "$expect" \
  --proof "$owned/restoration-proof.json" --json
test -s "$owned/restoration-proof.json"
git -C "$source_root" diff --binary -- > "$owned/consumer.patch"
test "$(wc -c < "$owned/consumer.patch")" -le 16777216
git -C "$source_root" diff --name-only > "$owned/consumer-changed-files.txt"
printf 'EF70_GENUINE_MANAGED_FINALIZE_SUCCEEDED preparation=%s\n' "$expect"


# Use the authentic retained preparation for the explicit reverse operation.
# A fresh transaction is never manufactured by deleting or rewriting the receipt.
"$EF70_NODE24" "$cli" restore --consumer "$source_root" \
  --from docs-2026-11-28-stable36 --to docs-2026-10-03-stable31 \
  --source-generation 3 --target-generation 2 \
  --preparation "$preparation" --expect "$expect" --json \
  | tee "$owned/restore-outcome.json"
git -C "$source_root" diff --exit-code
test -z "$(git -C "$source_root" status --porcelain)"
{ git -C "$source_root" rev-parse HEAD; git -C "$source_root" status --porcelain; } \
  > "$owned/restored-source-census.txt"
printf 'EF70_REAL_GENERATION3_TO_GENERATION2_ROLLBACK_VERIFIED\n'
