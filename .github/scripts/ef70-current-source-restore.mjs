// One corrective36->31 operation on an actual current PR70 checkout.
// Local proposal only until the sole publisher binds and publishes its three inputs.
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { existsSync, lstatSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const helperRevision = "65fec62e709b3c021a7115d40de7a737a56561b0";
const originalRevision = "eb27d6c24fdda2951f06b000bb8f28a8169d559b";
const originalTree = "965422a013e791c7909647e8f6c0ad79c68bbcb5";
const preparationDigest = "sha256:fbc08ca521f5127b5fa2a751d12c3d00997c4b4a3bd07c1aa20ca75359ed8891";
const fromCohort = "docs-2026-11-28-stable36";
const toCohort = "docs-2026-10-03-stable31";
const repository = { provider: "github", id: "1333298097", nameWithOwner: "agent-teams-ai/extension-foundation" };
const digest = (value) => "sha256:" + createHash("sha256").update(value).digest("hex");
const blob = (value) => createHash("sha1").update(Buffer.from("blob " + value.length + "\0")).update(value).digest("hex");
function required(name) {
  const value = process.env[name];
  assert(typeof value === "string" && value.length > 0 && !/[\0\r\n]/u.test(value), name);
  return value;
}
function sha(value, label) {
  assert(typeof value === "string" && /^(?!0{40}$)[0-9a-f]{40}$/u.test(value), label);
  return value;
}
function object(value, label) {
  assert(value !== null && typeof value === "object" && !Array.isArray(value), label);
  return value;
}
function exactKeys(value, names) {
  assert.deepEqual(Object.keys(value).toSorted(), [...names].toSorted());
}
function load(path) { return object(JSON.parse(readFileSync(path, "utf8")), path); }
function writeFresh(path, value) {
  writeFileSync(path, JSON.stringify(value, null, 2) + "\n", { flag: "wx", mode: 0o600 });
}
function canonicalDirectory(path) {
  assert.equal(realpathSync(path), path);
  const stat = lstatSync(path);
  assert(stat.isDirectory() && !stat.isSymbolicLink() && stat.uid === process.geteuid());
  return path;
}

let evidence, installation, helpers;
let stage = "hosted-inputs";
try {
  assert.equal(process.argv.length, 2);
  assert.equal(process.platform, "linux");
  assert.equal(process.arch, "x64");
  assert.equal(process.versions.node, "26.12.1");
  assert(availableParallelism() >= 1 && availableParallelism() <= 2);
  assert.equal(required("GITHUB_ACTIONS"), "true");
  assert.equal(required("GITHUB_REPOSITORY"), repository.nameWithOwner);
  assert.equal(required("GITHUB_REPOSITORY_ID"), repository.id);
  assert.equal(required("GITHUB_EVENT_NAME"), "push");
  assert.equal(required("GITHUB_REF"), "refs/heads/test/ef70-current-source-restore-20261129");
  assert.equal(process.env.NODE_OPTIONS, undefined);
  assert.equal(process.env.NODE_PATH, undefined);
  const event = load(required("GITHUB_EVENT_PATH"));
  assert.equal(event.deleted, false);
  const wrapperRevision = sha(required("GITHUB_SHA"), "Actual diagnostic wrapper push");
  assert.equal(event.after, wrapperRevision);
  const wrapper = canonicalDirectory(resolve(dirname(fileURLToPath(import.meta.url)), "../.."));
  const workspace = canonicalDirectory(realpathSync(required("GITHUB_WORKSPACE")));
  assert.equal(wrapper, join(workspace, "wrapper"));
  const inputPath = join(wrapper, ".github/ef70-current-source-restore/inputs.json");
  const input = load(inputPath);
  assert.equal(input.schemaVersion, 1);
  const currentRevision = sha(input.currentRevision, "Actual PR70 revision required at publication");
  const currentTree = sha(input.currentTree, "Actual PR70 tree required at publication");
  const authorityRevision = sha(input.authorityRevision, "Actual protected Q required at publication");
  const expected = load(join(wrapper, ".github/ef70-current-source-restore/expected-inverse-images.json"));
  assert.equal(expected.originalP, preparationDigest);
  assert.equal(expected.images.length, 6);
  const runId = required("GITHUB_RUN_ID"), runAttempt = required("GITHUB_RUN_ATTEMPT");
  for (const id of [runId, runAttempt]) assert(/^[1-9][0-9]*$/u.test(id));
  const runnerTemp = canonicalDirectory(realpathSync(required("RUNNER_TEMP")));
  const roots = {
    runnerTemp, runId, runAttempt,
    root: join(runnerTemp, "ef70-managed-real-" + runId + "-" + runAttempt),
    evidenceRoot: join(runnerTemp, "ef70-evidence-" + runId + "-" + runAttempt),
    prerequisiteGeneration: randomUUID(),
  };
  for (const path of [roots.root, roots.evidenceRoot]) {
    assert(!existsSync(path), "Fresh actual diagnostic roots; no retry into existing state");
    mkdirSync(path, { mode: 0o700 });
    canonicalDirectory(path);
  }
  const rootStat = lstatSync(roots.root);
  writeFresh(join(roots.root, "prerequisite-generation.json"), {
    schemaVersion: 1, ...roots, device: rootStat.dev, inode: rootStat.ino,
    ownerUID: rootStat.uid, createdAt: new Date().toISOString(),
    scope: "Actual corrective diagnostic roots; no canonical H2/H3 marker or claimed preflight.",
  });
  for (const name of ["bootstrap", "case-canonical"]) mkdirSync(join(roots.evidenceRoot, name), { mode: 0o700 });
  const harness = canonicalDirectory(join(workspace, "producer"));
  const consumer = canonicalDirectory(join(workspace, "source"));
  const central = canonicalDirectory(join(workspace, "central"));
  const node24 = realpathSync(required("EF70_NODE24_EXECUTABLE"));
  const node26 = realpathSync(required("EF70_NODE26_EXECUTABLE"));
  assert.equal(node26, realpathSync(process.execPath));
  process.env.EF70_COMPILER_GUARD_LOG = join(roots.evidenceRoot, "driver-runtime-guard.jsonl");
  await import(pathToFileURL(join(harness, "tools/ef70-managed-campaign/compiler-guard.ts")).href);
  const get = (path) => import(pathToFileURL(join(harness, "tools", path)).href);
  const [owned, ev, files, admission, prereq, proofs, checkouts, caches, transition, intake, processes] = await Promise.all([
    get("ef70-managed-campaign/owned-root.ts"), get("ef70-managed-adoption/evidence.ts"),
    get("ef70-managed-adoption/files.ts"), get("ef70-managed-adoption/admission.ts"),
    get("ef70-managed-adoption/prerequisites.ts"),
    get("ef70-managed-adoption/proofs.ts"), get("ef70-committed-recovery/checkouts.ts"),
    get("ef70-committed-recovery/prerequisites.ts"), get("ef70-committed-recovery/transition.ts"),
    get("ef70-committed-recovery/artifact-admission.ts"), get("ef70-managed-adoption/processes.ts"),
  ]);
  helpers = { ev, files, processes };
  const environment = owned.observationChildEnvironment(process.env);
  for (const key of ["ACTIONS_RUNTIME_TOKEN", "ACTIONS_ID_TOKEN_REQUEST_TOKEN", "ACTIONS_ID_TOKEN_REQUEST_URL", "NPM_TOKEN", "NPM_AUTH_TOKEN"]) delete environment[key];
  for (const name of ["corepack-cache", "pnpm-store", "npm-cache", "tmp"]) mkdirSync(join(roots.root, name), { mode: 0o700 });
  // npm loads user and global configuration independently; the same path is rejected.
  // Keep both files empty, separate and private to this fresh operation root.
  const userConfig = join(roots.root, "npm-user.npmrc");
  const globalConfig = join(roots.root, "npm-global.npmrc");
  for (const path of [userConfig, globalConfig]) {
    writeFileSync(path, "", { flag: "wx", mode: 0o600 });
  }
  for (const key of Object.keys(environment)) {
    if (/^npm_config_(?:userconfig|globalconfig)$/iu.test(key)) delete environment[key];
  }
  Object.assign(environment, {
    PATH: dirname(node26) + ":" + required("PATH"),
    AGENT_TEAMS_DOCS_UPGRADE_NODE24_EXECUTABLE: node24,
    AGENT_TEAMS_DOCS_UPGRADE_NODE26_EXECUTABLE: node26,
    COREPACK_HOME: join(roots.root, "corepack-cache"), pnpm_config_store_dir: join(roots.root, "pnpm-store"),
    npm_config_cache: join(roots.root, "npm-cache"), npm_config_registry: "https://registry.npmjs.org/",
    npm_config_userconfig: userConfig, npm_config_globalconfig: globalConfig, TMPDIR: join(roots.root, "tmp"),
    NODE_OPTIONS: "--import=" + pathToFileURL(join(harness, "tools/ef70-managed-campaign/compiler-guard.ts")).href,
    EF70_COMPILER_GUARD_LOG: join(roots.evidenceRoot, "runtime-guard.jsonl"),
    PNPM_MAX_WORKERS: "1", GOMAXPROCS: "2", RAYON_NUM_THREADS: "2",
  });
  const c = {
    roots, harness, consumer, central, harnessRevision: helperRevision,
    sourceRevision: currentRevision, authorityRevision, targetCohort: fromCohort,
    node24, node26, npmEntrypoint: join(dirname(dirname(node26)), "lib/node_modules/npm/bin/npm-cli.js"), environment,
  };
  files.siblingRoots([wrapper, consumer, harness, central, roots.root, roots.evidenceRoot]);
  evidence = new ev.AdoptionEvidence(c);
  evidence.retain("publication-inputs.json", readFileSync(inputPath));
  evidence.record("actual-diagnostic-host", {
    wrapperRevision, currentRevision, currentTree, authorityRevision, runId, runAttempt,
    helperRevision, originalRevision, originalTree, originalArtifactId: 15318389095,
    scope: "One corrective restore with actual hosted identity. No H1/H2/H3 qualification claim.",
  });
  stage = "fresh-current-checkouts";
  assert.equal(evidence.git(wrapper, "wrapper-head", ["rev-parse", "HEAD"]), wrapperRevision);
  assert.equal(evidence.git(wrapper, "wrapper-clean", ["status", "--porcelain=v1", "--untracked-files=all"]), "");
  for (const [root, revision, name] of [[consumer, currentRevision, "extension-foundation"], [harness, helperRevision, "engineering-foundation"], [central, authorityRevision, ".github"]]) {
    checkouts.assertCheckout(evidence, root, revision, name.replace(".", "central"));
    assert(["https://github.com/agent-teams-ai/" + name, "https://github.com/agent-teams-ai/" + name + ".git"].includes(evidence.git(root, name.replace(".", "central") + "-origin", ["remote", "get-url", "origin"])));
  }
  await intake.assertCurrentPR(evidence, "admission-current-pr70");
  await ev.assertCurrentAuthority(evidence, "admission-protected-authority");
  assert(!existsSync(join(consumer, "node_modules")) && !existsSync(join(consumer, ".agent-teams-local")));
  const current = checkouts.captureCheckout(evidence, consumer, "current-source");
  assert.equal(current.tree, currentTree);
  checkouts.verifyLineage((args) => evidence.git(consumer, "original-current-lineage", args), { originalRevision, originalTree, currentRevision, currentTree });
  assert.equal(current.profile.schemaVersion, 4);
  assert.equal(current.profile.cohort.cohortId, fromCohort);
  assert.equal(files.json(join(consumer, "package.json")).packageManager, "pnpm@11.20.0");
  const originalRoot = checkouts.cloneFixture(evidence, originalRevision, "original-source-cache");
  const original = checkouts.captureCheckout(evidence, originalRoot, "original-source");
  assert.equal(original.tree, originalTree);
  assert.equal(original.profile.schemaVersion, 3);
  assert.equal(original.profile.cohort.cohortId, toCohort);
  assert.equal(files.json(join(originalRoot, "package.json")).packageManager, "pnpm@11.18.0");
  admission.observeRuntimes(evidence);
  stage = "unchanged-original-p";
  const archiveRoot = canonicalDirectory(join(runnerTemp, "ef70-corrective-intake-" + runId + "-" + runAttempt));
  const archiveIntake = load(join(archiveRoot, "intake.json"));
  assert.equal(archiveIntake.artifactId, 15318389095);
  assert.equal(archiveIntake.zipSha256, "sha256:5aa3334cc2c440dd19f0c6fd4ff9266dda1de6cba94e60ff8cc43f9063061108");
  const pContent = files.bytes(join(archiveRoot, "restoration-proof.json.prepared"));
  assert.equal(pContent.length, 445672);
  assert.equal(digest(pContent), preparationDigest);
  const p = object(JSON.parse(pContent.toString("utf8")), "Original P");
  exactKeys(p, ["schemaVersion", "protocol", "sourceGeneration", "targetGeneration", "consumer", "sourceRevision", "sourceTree", "sourceInventoryDigest", "sourceCohort", "targetCohort", "controller", "kernel", "plan", "initialProofPath"]);
  assert.equal(p.schemaVersion, 1);
  assert.equal(p.protocol, "agent-teams.managed-generation3-preparation/v1");
  assert.equal(p.sourceGeneration, 2); assert.equal(p.targetGeneration, 3);
  assert.equal(p.sourceRevision, originalRevision); assert.equal(p.sourceTree, originalTree);
  assert.deepEqual(p.sourceCohort, original.profile.cohort);
  assert.deepEqual(p.targetCohort, current.profile.cohort);
  assert.deepEqual(p.consumer, {
    root: "/home/runner/work/extension-foundation/extension-foundation/source",
    device: "2049", inode: "4726347", birthtimeNs: "1795968546498700685", repository,
  });
  const completionContent = files.bytes(join(archiveRoot, "restoration-proof.json"));
  assert.equal(digest(completionContent), "sha256:17959fc2668528fb3c56cb6099bb75bccd827b6a406bc728f2610f1eee4c8ff7");
  const completion = object(JSON.parse(completionContent.toString("utf8")), "Original completion");
  exactKeys(completion, ["schemaVersion", "protocol", "preparationDigest", "receipt", "activation"]);
  assert.equal(completion.schemaVersion, 1);
  assert.equal(completion.protocol, "agent-teams.managed-generation3-completion/v1");
  assert.equal(completion.preparationDigest, preparationDigest);
  assert.equal(completion.activation, "verified-current-v3");
  stage = "actual-controller-and-authority";
  const corepack = prereq.prepareManagers(evidence);
  prereq.installAuthorityMetadata(evidence, corepack);
  const registry = files.json(join(central, "governance/docs-qualified-cohorts.json"));
  const owner = await import(pathToFileURL(join(central, "scripts/docs-cohort-policy.mjs")).href);
  ev.invoke(owner, "validateDocsQualifiedCohorts", [registry, files.json(join(central, "governance/docs-qualified-cohorts.schema.json"))]);
  const records = registry.cohorts.filter((record) => record.cohort_id === fromCohort);
  assert.equal(records.length, 1);
  const record = records[0];
  assert.equal(record.record_digest, "sha256:d9bdd022e9f4b6c79aeb013d268c9e1f94fabfcd479f4dea8bd2d0d2b2f0829b");
  assert.deepEqual(record.upgrade_from, [toCohort]);
  assert.deepEqual(record.rollback_to, [toCohort]);
  const stripLifecycle = (value) => Object.fromEntries(Object.entries(value).filter(([key]) => key !== "lifecycleState" && key !== "canaryRepositoryIds"));
  const projection = object(ev.invoke(owner, "qualifiedCohortProjection", [registry, fromCohort]), "Actual stable36 projection");
  assert.deepEqual(stripLifecycle(projection), p.targetCohort);
  assert.deepEqual(stripLifecycle(object(ev.invoke(owner, "qualifiedCohortProjection", [registry, toCohort]), "Actual stable31 projection")), p.sourceCohort);
  const candidatePath = join(central, "governance/evidence/docs-cohorts", fromCohort, "candidate-input.json");
  const candidate = files.json(candidatePath);
  assert.equal(candidate.qualified, false);
  assert.equal(record.candidate_digest, files.selected(candidatePath).sha256);
  for (const [key, value] of Object.entries(candidate.proposedRecord)) assert.deepEqual(record[key], value);
  const target = { record, projection, binding: stripLifecycle(projection), coordinates: record.packages, candidatePath, workflowRevision: sha(record.reusable_workflow.revision, "Actual old stable36 R") };
  evidence.record("corrective-authority-selection", {
    authorityRevision, registry: files.selected(join(central, "governance/docs-qualified-cohorts.json")),
    target, sourceBinding: p.sourceCohort,
    scope: "No repaired-R requirement is imposed on historical36. Published restore owns supported lifecycle, exact rollback edge and repeated actual Q reads.",
  });
  await ev.assertCurrentAuthority(evidence, "controller-before-authority");
  const controller = await prereq.prepareController(evidence, target);
  installation = controller.controllerInstallation;
  const frozenTargetLock = files.retainAt(roots.evidenceRoot, "bootstrap/actual-current-target-lock.yaml", files.bytes(join(consumer, "pnpm-lock.yaml")));
  const prerequisites = { ...controller, corepack, targetLock: files.selected(frozenTargetLock) };
  const context = await proofs.createProofContext(evidence, current, target, prerequisites);
  assert.deepEqual(context.builds.controller, p.controller);
  assert.deepEqual(context.builds.kernel, p.kernel);
  assert.equal(p.controller.buildIdentity, "sha256:5d5563eb771de586b7d43e58aa68d1e62d92a58bff87a362ff5b8b7d582dac80");
  assert.equal(p.kernel.buildIdentity, "sha256:89c1df01b0fd3ea5d8db6adf51fa65a92f8509aaffde78217cb31a2c9084e8e1");
  ev.invoke(context.kernel, "assertKnownFileTransactionPlan", [p.plan]);
  assert.equal(p.plan.planDigest, "sha256:08ed84ba48e6c3d45f04f1c1993230c9cefb5dc62907590a17280cd16736d77e");
  assert.equal(p.sourceInventoryDigest, ev.invoke(context.kernel, "sha256Json", [original.images.map((image) => ({ path: image.path, digest: "sha256:" + image.sha256, mode: image.mode }))]));
  const image = (value) => {
    exactKeys(value, ["contentBase64", "digest", "mode", "size"]);
    const content = Buffer.from(value.contentBase64, "base64");
    assert.equal(content.toString("base64"), value.contentBase64);
    assert(content.length > 0 && content.length <= 8 * 1024 * 1024);
    assert.equal(content.length, value.size); assert.equal(digest(content), value.digest);
    assert.equal(value.mode, 0o644);
    return { content, digest: value.digest, mode: value.mode };
  };
  assert.deepEqual(p.plan.operations.map((operation) => operation.path), expected.images.map((entry) => entry.path));
  const operations = p.plan.operations.map((operation, index) => {
    assert.equal(operation.precondition.state, "known-file");
    assert.equal(operation.precondition.acceptedPreimages.length, 1);
    const old = image(operation.precondition.acceptedPreimages[0]);
    const post = image(operation.postimage), want = expected.images[index];
    assert.equal(old.digest, want.expectedRestoredSha256); assert.equal(blob(old.content), want.expectedRestoredBlob);
    assert.equal(old.content.length, want.bytes);
    assert.equal(post.digest, want.requiredCurrentPostDigest); assert.equal(blob(post.content), want.requiredCurrentPostBlob);
    for (const [root, content] of [[originalRoot, old.content], [consumer, post.content]]) {
      assert(files.bytes(join(root, operation.path)).equals(content));
      assert.equal(files.regularImage(join(root, operation.path)).mode, 0o644);
    }
    return { path: operation.path, original: old, target: post };
  });
  const retained = [
    { path: files.retainAt(roots.evidenceRoot, "original-proofs/original.prepared", pContent), content: pContent },
    { path: files.retainAt(roots.evidenceRoot, "original-proofs/original-completion.json", completionContent), content: completionContent },
  ];
  const preparation = { path: retained[0].path, digest: preparationDigest, content: pContent, value: p, operations };
  const originalReceipt = proofs.assertReceipt(context, preparation, completion.receipt);
  assert.equal(originalReceipt.receiptDigest, "sha256:95e45fcdb34d7365cc28f0137fbc405c0376926724fb387ee48e3930149aef45");
  const originalProofs = { preparation, retained };
  evidence.record("original-proof-transport", { originalRun: 46282357548, artifactId: 15318389095, preparation: files.selected(preparation.path), historicalConsumer: p.consumer, currentConsumer: current.identity, originalCompletion: files.selected(retained[1].path), noInventedReceiptCompanion: true });
  stage = "real-frozen-source-and-target-caches";
  const expectedSource = caches.prepareCaches(evidence, { current, original, originalRevision, originalRoot }, corepack);
  proofs.assertInstalledTarget(context);
  stage = "one-public-committed-restore";
  const selected = await transition.executeRecovery(context, originalProofs, expectedSource);
  stage = "authentic-six-image-export";
  assert.deepEqual(selected.operations.map((operation) => operation.path), expected.images.map((entry) => entry.path));
  const changed = evidence.command("actual-corrective-paths", "/usr/bin/git", ["--no-replace-objects", "diff", "--no-ext-diff", "--no-textconv", "--no-renames", "--name-only", "-z", currentRevision, "--"], consumer).toString("utf8").split("\0").filter(Boolean).toSorted();
  assert.deepEqual(changed, expected.images.map((entry) => entry.path).toSorted());
  const exported = expected.images.map((want) => {
    const content = files.bytes(join(consumer, want.path));
    assert.equal(digest(content), want.expectedRestoredSha256); assert.equal(blob(content), want.expectedRestoredBlob);
    assert.equal(files.regularImage(join(consumer, want.path)).mode, 0o644);
    const path = files.retainAt(roots.evidenceRoot, "authentic-restored-files/" + want.path, content);
    return { path: want.path, bytes: content.length, sha256: digest(content), blob: blob(content), gitMode: "100644", retained: files.selected(path) };
  });
  const patch = evidence.command("actual-corrective-patch", "/usr/bin/git", ["--no-replace-objects", "diff", "--no-ext-diff", "--no-textconv", "--no-renames", "--binary", "--full-index", currentRevision, "--"], consumer);
  assert(patch.length > 0 && patch.length <= 8 * 1024 * 1024);
  const patchPath = files.retainAt(roots.evidenceRoot, "authentic-corrective-inverse.patch", patch);
  // executeRecovery has already authenticated the actual inverse receipt, complete
  // current selection, foreign images, installed source, idle state and final Q/PR70.
  const envelope = files.json(join(evidence.rawRoot, "actual-restored-envelope.json"));
  const receiptPath = evidence.output("actual-corrective-inverse-receipt", envelope.receipt);
  const manifest = evidence.output("corrective-artifact-manifest", { schemaVersion: 1, success: true, selfExcluded: true, files: files.inventory(roots.evidenceRoot, false) });
  const completed = evidence.output("corrective-restore-complete", {
    schemaVersion: 1, evidenceClass: "actual-published-corrective-committed-restoration", outcome: "restored",
    wrapperRevision, currentRevision, currentTree, authorityRevision, helperRevision,
    actualCurrentRoot: current.identity, originalRevision, originalTree, originalArtifactId: 15318389095,
    originalPreparation: files.selected(preparation.path), actualCurrentSelection: files.selected(selected.path),
    receipt: files.selected(receiptPath), files: exported, patch: files.selected(patchPath), manifest: files.selected(manifest),
    hostRunId: runId, hostRunAttempt: runAttempt,
    scope: "Six authentic corrective inverse images only. Sole publisher must independently accept this operation and fresh descendant CAS before constructing C with the actual H2 caller. No H1/H2/H3/E/U/QUALIFIED/merge claim.",
  });
  stage = "complete";
  console.log(JSON.stringify({ outcome: "corrective-restore-complete", currentRevision, completion: files.selected(completed) }));
} catch (error) {
  const failures = [error];
  if (evidence && helpers) {
    try {
      const { ev, files, processes } = helpers;
      const census = processes.processCensus([evidence.config.consumer, evidence.config.roots.root]);
      evidence.record("failure-process-census", census);
      const settled = processes.isProcessCensusSettled(census);
      if (settled) {
        evidence.record("failure-images", files.inventory(evidence.config.consumer));
        evidence.record("failure-debt", processes.retainedDebt(evidence));
        if (installation) evidence.record("failure-owner-barrier", await processes.publicBarrier(installation, evidence.config.consumer));
      }
      evidence.output("corrective-restore-failure", { stage, observedOwnedRootsSettled: settled, failures: failures.map((failure) => ev.errorObservation(failure)), scope: "No retry, cleanup, fabricated images, or acceptance after uncertain/partial restore." });
    } catch (captureError) { failures.push(captureError); }
  }
  console.error(JSON.stringify({ outcome: "corrective-restore-failed", stage, failures: failures.map((failure) => helpers ? helpers.ev.errorObservation(failure) : { message: String(failure) }) }));
  process.exitCode = 1;
}
