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
printf '%s\n' '{"name":"ef70-controller","private":true,"type":"module","dependencies":{"@agent-teams/docs-protocol-agent-teams":"0.8.0","corepack":"0.36.0","pnpm":"11.20.0"}}' > "$controller/package.json"
npm install --prefix "$controller" --ignore-scripts --no-audit --no-fund
resolver="$controller/node_modules/pnpm/bin/pnpm.cjs"
export AGENT_TEAMS_DOCS_UPGRADE_COREPACK_ENTRYPOINT="$controller/node_modules/corepack/dist/corepack.js"
export AGENT_TEAMS_DOCS_UPGRADE_NODE24_EXECUTABLE="$EF70_NODE24"
export AGENT_TEAMS_DOCS_UPGRADE_NODE26_EXECUTABLE="$EF70_NODE26"
cli="$controller/node_modules/@agent-teams/docs-protocol-agent-teams/dist/cli.js"
test -f "$cli" && test -f "$resolver" && test -f "$AGENT_TEAMS_DOCS_UPGRADE_COREPACK_ENTRYPOINT"
# Seed the genuine source lock's package store using its exact original
# manager. The controller must still do the inverse activation offline.
(
  cd "$source_root"
  test "$(node -p 'require("./package.json").packageManager')" = pnpm@11.18.0
  test "$("$EF70_NODE26" "$AGENT_TEAMS_DOCS_UPGRADE_COREPACK_ENTRYPOINT" pnpm --version)" = 11.18.0
  "$EF70_NODE26" "$AGENT_TEAMS_DOCS_UPGRADE_COREPACK_ENTRYPOINT" pnpm install \
    --frozen-lockfile --ignore-scripts --ignore-pnpmfile --engine-strict --strict-peer-dependencies
  test -z "$(git status --porcelain)"
  printf 'EF70_ORIGINAL_FROZEN_SOURCE_STORE_SEEDED\n'
)
(cd "$owned" && test "$("$EF70_NODE26" "$resolver" --version)" = "11.20.0")
central_root="$(realpath "$2")"
producer_root="$(realpath "$3")"
test "$(git -C "$central_root" rev-parse HEAD)" = b83d72c9bf53226700e40af6a167672602390c7c
test "$(git -C "$producer_root" rev-parse HEAD)" = 609046eed305ead920287e08ba217aebf283da6c
"$EF70_NODE26" --input-type=module - "$central_root/governance/docs-qualified-cohorts.json" <<'JS'
import {readFileSync} from "node:fs";
const registry=JSON.parse(readFileSync(process.argv[2],"utf8"));
const record=registry.cohorts.find(x=>x.cohort_id==="docs-2026-11-29-stable37");
if(record?.record_digest!=="sha256:fa6937ad34db0433252e7ba259fb80549b12dd6cdfbfa5f6828681dac1a0d430" || record.reusable_workflow?.revision!=="3312954a5cb94624917bb59810ffa4731ea5bfa6" || record.cohort_generation!==3) throw Error("Unexpected qualified stable37 record");
JS
# Only disposable untracked symlinks to the one verified controller dependency set.
# No tracked source, Central authority, or source lock bytes are edited.
ln -s "$controller/node_modules" "$producer_root/node_modules"
ln -s "$controller/node_modules" "$central_root/node_modules"
"$EF70_NODE26" "$producer_root/tools/ef70-managed-campaign/compose-selected-lock.ts" \
  "$source_root" "$central_root" docs-2026-11-29-stable37 "$owned/composed"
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
  --to docs-2026-11-29-stable37 --source-generation 2 --target-generation 3 \
  --prepare --restoration-proof "$owned/restoration-proof.json" \
  --target-lockfile "$owned/target-lock.yaml" \
  --target-lockfile-sha256 "sha256:$digest" --json
# The source checkout is intentionally disposable; the original EF PR branch,
# protected main and live H1 source are never written by this workflow.
preparation="$owned/restoration-proof.json.prepared"
test -s "$preparation"
expect="sha256:$(sha256sum "$preparation" | cut -d ' ' -f1)"
"$EF70_NODE24" "$cli" finalize --consumer "$source_root" \
  --from docs-2026-10-03-stable31 --to docs-2026-11-29-stable37 \
  --source-generation 2 --target-generation 3 \
  --preparation "$preparation" --expect "$expect" \
  --proof "$owned/restoration-proof.json" --json
test -s "$owned/restoration-proof.json"
git -C "$source_root" diff --binary -- > "$owned/consumer.patch"
test "$(wc -c < "$owned/consumer.patch")" -le 16777216
git -C "$source_root" diff --name-only > "$owned/consumer-changed-files.txt"
printf 'EF70_GENUINE_MANAGED_FINALIZE_SUCCEEDED preparation=%s\n' "$expect"
"$EF70_NODE26" --input-type=module - "$source_root" "$owned/restoration-proof.json" "$owned/consumer-changed-files.txt" <<'JS'
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
const [root, proofPath, changedPath] = process.argv.slice(2);
const proof = JSON.parse(readFileSync(proofPath, "utf8"));
const receipt = proof.receipt;
if (proof.schemaVersion !== 1 || proof.activation !== "verified-current-v3" || receipt?.outcome !== "applied") {
  throw new Error("Live managed activation and receipt must be complete");
}
const expectedPaths = [
  ".github/workflows/docs-protocol.yml",
  "architecture/foundation/docs-consumer-integration.json",
  "architecture/foundation/docs-protocol-managed-state.json",
  "package.json",
  "pnpm-lock.yaml",
  "pnpm-workspace.yaml",
];
const actualPaths = readFileSync(changedPath, "utf8").trim().split("\n");
if (JSON.stringify(actualPaths) !== JSON.stringify(expectedPaths) ||
  JSON.stringify(receipt.operations?.map(x => x.path)) !== JSON.stringify(expectedPaths)) {
  throw new Error("Managed output changed the selected six-path scope");
}
for (const step of receipt.operations) {
  if (step.outcome !== "replaced") throw new Error("Incomplete managed output: " + step.path);
  const digest = "sha256:" + createHash("sha256").update(readFileSync(join(root, step.path))).digest("hex");
  if (digest !== step.resultDigest) throw new Error("Managed postimage digest mismatch: " + step.path);
}
console.log("EF70_REAL_MANAGED_RECEIPT_AND_SIX_POSTIMAGES_QUALIFIED");
JS
# The exact accepted six-file migration is projected as bounded machine-readable
# public repository source evidence for the separate owner PR; no secret values or
# arbitrary filesystem paths are emitted. This is not a merged-branch receipt.
"$EF70_NODE26" --input-type=module - "$source_root" "$owned/restoration-proof.json" <<'JS'
import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import {join} from "node:path";
const [root, proofPath] = process.argv.slice(2);
const receipt = JSON.parse(readFileSync(proofPath, "utf8")).receipt;
const expected = [".github/workflows/docs-protocol.yml",
  "architecture/foundation/docs-consumer-integration.json",
  "architecture/foundation/docs-protocol-managed-state.json",
  "package.json","pnpm-lock.yaml","pnpm-workspace.yaml"];
if (receipt?.outcome !== "applied" ||
    JSON.stringify(receipt.operations?.map(v=>v.path)) !== JSON.stringify(expected)) {
  throw Error("No authentic six-postimage receipt for transfer");
}
let total=0;
for (const [i, path] of expected.entries()) {
  const bytes=readFileSync(join(root,path));
  const digest="sha256:"+createHash("sha256").update(bytes).digest("hex");
  if (digest!==receipt.operations[i]?.resultDigest) throw Error("Postimage mismatch: "+path);
  const content=bytes.toString("utf8");
  if (!Buffer.from(content,"utf8").equals(bytes) || bytes.length>300000 || (total+=bytes.length)>500000)
    throw Error("Migration projection has non-text or unbounded bytes");
  console.log("EF70_MIGRATED_FILE_V1 "+JSON.stringify({
    repository:"agent-teams-ai/extension-foundation",
    originalRevision:"eb27d6c24fdda2951f06b000bb8f28a8169d559b",
    sourceAuthority:"b83d72c9bf53226700e40af6a167672602390c7c",
    receiptDigest:receipt.receiptDigest,
    path,sha256:digest,bytes:bytes.length,content
  }));
}
console.log("EF70_MIGRATED_FILE_PROJECTION_COMPLETE_V1 "+JSON.stringify({files:expected.length,totalBytes:total}));
JS

# Focused diagnostic only: authenticate the actual stable37 transaction and
# its inverse before unrelated committed-consumer quality gates. No test fixture
# or managed postimage is manually edited; full online package, Docs and CI
# remain mandatory on the real EF PR, never inferred from this isolated job.
printf 'EF70_GENUINE_RESTORE_START\n'
"$EF70_NODE24" "$cli" restore --consumer "$source_root" \
  --from docs-2026-11-29-stable37 --to docs-2026-10-03-stable31 \
  --source-generation 3 --target-generation 2 \
  --preparation "$preparation" --expect "$expect" --json \
  | tee "$owned/restoration-result.json"
# Verify the actual inverse output against original tracked source bytes.
git -C "$source_root" diff --exit-code -- \
  .github/workflows/docs-protocol.yml \
  architecture/foundation/docs-consumer-integration.json \
  architecture/foundation/docs-protocol-managed-state.json \
  package.json pnpm-lock.yaml pnpm-workspace.yaml
test -s "$owned/restoration-result.json"
printf 'EF70_GENUINE_INVERSE_RESTORATION_AND_ORIGINAL_SIX_IMAGES_PASSED\n'
printf 'EF70_STABLE37_FOCUSED_TRANSACTION_ONLY_PASSED; NOT_CONSUMER_CI_OR_CANARY\n'
