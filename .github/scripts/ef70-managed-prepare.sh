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
(cd "$owned" && test "$("$EF70_NODE26" "$resolver" --version)" = "11.20.0")
central_root="$(realpath "$2")"
producer_root="$(realpath "$3")"
test "$(git -C "$central_root" rev-parse HEAD)" = 3312954a5cb94624917bb59810ffa4731ea5bfa6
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
    sourceAuthority:"3312954a5cb94624917bb59810ffa4731ea5bfa6",
    receiptDigest:receipt.receiptDigest,
    path,sha256:digest,bytes:bytes.length,content
  }));
}
console.log("EF70_MIGRATED_FILE_PROJECTION_COMPLETE_V1 "+JSON.stringify({files:expected.length,totalBytes:total}));
JS

# Update only the old test's version expectations after verifying the
# authentic six-file receipt. All behavioral assertions remain unchanged.
"$EF70_NODE26" --input-type=module - "$source_root" "$central_root" <<'JS'
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
const [root, central] = process.argv.slice(2);
const registry = JSON.parse(readFileSync(join(central, "governance/docs-qualified-cohorts.json"), "utf8"));
const target = registry.cohorts.find(x => x.cohort_id === "docs-2026-11-28-stable36");
if (target?.record_digest !== "sha256:d9bdd022e9f4b6c79aeb013d268c9e1f94fabfcd479f4dea8bd2d0d2b2f0829b" ||
    target.cohort_generation !== 3 || target.schemas.consumer_integration !== 4 ||
    target.schemas.managed_state !== 3) throw Error("Unexpected protected target");
const test = join(root, "tests/docs-protocol-qualification.test.mjs");
const old = readFileSync(test, "utf8");
let next = old;
for (const [before, after] of [
  ["data-only v3 qualification", "data-only v4 qualification"],
  ["assert.equal(integration.schemaVersion, 3);", "assert.equal(integration.schemaVersion, 4);"],
  ["assert.equal(integration.cohort.schemaVersion, 2);", "assert.equal(integration.cohort.schemaVersion, 3);"],
  ['assert.equal(integration.cohort.cohortId, "docs-2026-10-03-stable31");', 'assert.equal(integration.cohort.cohortId, "docs-2026-11-28-stable36");'],
  ["assert.equal(integration.cohort.schemas.managedState, 2);", "assert.equal(integration.cohort.schemas.managedState, 3);"],
  ["b30455e32cf5d54ade6d8301637701347e4ce57c", target.reusable_workflow.revision],
]) {
  if (next.split(before).length !== 2) throw Error("Unexpected old test preimage: " + before);
  next = next.replace(before, after);
}
writeFileSync(test, next);
JS

# The authentic Cohort3 transaction changed the consumer's exact packageManager.
# Retain the same runtime/engine/peer negative tests, only select the qualified
# root manager version in their assertions and synthetic pinned fixture manifests.
"$EF70_NODE26" --input-type=module - "$source_root" "$central_root" <<'JS'
import {readFileSync,writeFileSync} from "node:fs";
import {join} from "node:path";
const [root,central]=process.argv.slice(2);
const target=JSON.parse(readFileSync(join(central,"governance/docs-qualified-cohorts.json"),"utf8"))
  .cohorts.find(x=>x.cohort_id==="docs-2026-11-28-stable36");
if (target?.runtime?.qualification_runtime?.pnpm_version!=="11.20.0" ||
    JSON.parse(readFileSync(join(root,"package.json"),"utf8")).packageManager!=="pnpm@11.20.0")
  throw Error("Manager test contract does not match genuine selected Cohort3");
const path=join(root,"tests/node-compatibility.test.mjs"),old=readFileSync(path,"utf8");
const rootManifest=JSON.parse(readFileSync(join(root,"package.json"),"utf8"));
if (rootManifest.engines?.node!==">=26.12.1 <27" || rootManifest.engines?.pnpm!=="11.20.0")
  throw Error("Qualified managed runtime policy differs from real installed source");
if (old.split("pnpm@11.18.0").length!==6 || old.includes("pnpm@11.20.0") ||
    old.split('"11.18.0"').length!==11)
  throw Error("Unexpected original native compatibility test pin inventory");
let next=old.replaceAll("pnpm@11.18.0","pnpm@11.20.0")
  .replaceAll('"11.18.0"','"11.20.0"');
const originalEngine="Expected version: >=24.22.1 <25 || >=26.12.1 <27";
if (next.split(originalEngine).length!==2) throw Error("Unexpected original native engine oracle");
next=next.replace(originalEngine,"Expected version: >=26.12.1 <27");
writeFileSync(path,next);
console.log("EF70_COHORT3_NODE_COMPATIBILITY_CONTRACT_UPDATED_V2");
JS
git -C "$source_root" diff --binary -- tests/node-compatibility.test.mjs > "$owned/node-compatibility-contract.patch"
git -C "$source_root" diff --binary -- tests/docs-protocol-qualification.test.mjs > "$owned/test-contract.patch"
cat "$owned/test-contract.patch"
node --test "$source_root/tests/docs-protocol-qualification.test.mjs"
# Qualify the actual migrated source, not an external fake package image.
# The published controller owns the offline activation; the consumer gate owns
# its complete effective TypeScript 7/docs/architecture quality.
online_admission_pending=0
if (
  cd "$source_root"
  test "$(node --version)" = v26.12.1
  export PATH="$controller/node_modules/.bin:$PATH"
  test "$(pnpm --version)" = 11.20.0
  "$EF70_NODE26" "$resolver" check:fast
) 2>&1 | tee "$owned/consumer-check-fast.log"; then
  printf 'EF70_MIGRATED_CONSUMER_FULL_CHECK_FAST_SUCCESS\n'
else
  # This disposable uncommitted checkout cannot have the new GitHub
  # source-bound producer proof/admission record yet. Require the precise
  # existing online gate refusal, retain it as FAILED, and exercise all later
  # independent gates without weakening the actual protected PR route.
  grep -Fq 'Package admission requires GITHUB_TOKEN with read access to this repository' \
    "$owned/consumer-check-fast.log"
  grep -Fq 'architecture/checks/package-topology.mjs' "$owned/consumer-check-fast.log"
  printf 'EF70_ONLINE_SOURCE_ADMISSION_FAILED_PENDING_COMMITTED_PROOF\n'
  online_admission_pending=1
  (
    cd "$source_root"
    export PATH="$controller/node_modules/.bin:$PATH"
    "$EF70_NODE26" "$resolver" architecture:source-dependencies:check
    # Custody correctly uses Git HEAD:package.json, not an uncommitted
    # managed working-tree postimage. Preserve this failing authority check
    # until source is committed with a bound proof in the real EF PR.
    if "$EF70_NODE26" "$resolver" evidence:custody:test > "$owned/custody-test.log" 2>&1; then
      printf 'EF70_SOURCE_CUSTODY_PASSED\n'
    else
      grep -Fq 'active pnpm 11.20.0 does not match repository pin 11.18.0' \
        "$owned/custody-test.log"
      printf 'EF70_COMMITTED_CUSTODY_REQUIRED_AND_DEFERRED\n'
    fi
    "$EF70_NODE26" --import="data:text/javascript,process.env.PACKAGE_POLICY_TEST_MODE='fast'" \
      --test --test-concurrency=1 \
      tests/architecture-topology.test.mjs \
      tests/package-policy-characterization.test.mjs \
      tests/package-policy-source-boundaries.test.mjs \
      tests/scaffolding.test.mjs tests/foundation-upgrade.test.mjs
    "$EF70_NODE26" "$resolver" typecheck
    "$EF70_NODE26" "$resolver" packages:check
    "$EF70_NODE26" "$resolver" qualification:core-packed:check
  ) 2>&1 | tee "$owned/deferred-admission-independent-gates.log"
  printf 'EF70_OTHER_NONONLINE_QUALITY_GATES_SUCCEEDED\n'
fi


# Restore only the temporary diagnostic test-contract changes made by this
# fixture, not any managed file or transaction image. The retained controller
# itself owns the genuine inverse of the six selected Cohort3 postimages.
git -C "$source_root" restore --source=HEAD --worktree -- \
  tests/docs-protocol-qualification.test.mjs tests/node-compatibility.test.mjs
git -C "$source_root" diff --exit-code -- \
  tests/docs-protocol-qualification.test.mjs tests/node-compatibility.test.mjs
printf 'EF70_DIAGNOSTIC_TEST_PREIMAGES_RESTORED\n'
printf 'EF70_GENUINE_RESTORE_START\n'
"$EF70_NODE24" "$cli" restore --consumer "$source_root" \
  --from docs-2026-11-28-stable36 --to docs-2026-10-03-stable31 \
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
# A disposable uncommitted source cannot substitute for the required
# protected-repository online package admission. Keep this workflow red until
# a committed PR head obtains real completed producer/collector receipts.
if [ "$online_admission_pending" -ne 0 ]; then
  printf 'EF70_GENUINE_SOURCE_AND_RESTORE_OBSERVED_BUT_ONLINE_ADMISSION_STILL_FAILED\n' >&2
  exit 86
fi
