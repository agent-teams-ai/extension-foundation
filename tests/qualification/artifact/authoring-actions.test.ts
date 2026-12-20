import { deepEqual, equal, ok } from "node:assert/strict";
import test from "node:test";
import { createPointContribution } from "@extension-foundation/core";
import { readAuthoringFacts, previewAuthoringCandidate, explainAuthoringRefusal,
  titleAuthoringProfile, type AuthoringSnapshot } from "./authoring-actions.ts";

const digest = "sha256:" + "a".repeat(64);
const owner = { id: "test/title-rules", revision: 1, contracts: [{ id: "test/title-rule", revision: 1,
  operation: "add", validate: (value: unknown): value is { enabled: boolean } => typeof value === "object" &&
    value !== null && Object.keys(value).length === 1 && "enabled" in value && typeof value.enabled === "boolean" }] } as const;
// This independent schema is a boundary test; CHAIN's real schema is supplied by the packaged kit.
const snapshot: AuthoringSnapshot = { profile: titleAuthoringProfile, scope: "test/author", revision: digest,
  source: "selected-release", complete: true, configuration: "new-rule-required", points: [{
    id: "test/title-rules", revision: 1, operation: "add", dataContract: "test/title-rule", dataRevision: 1,
    publisher: "publisher/heading-test", ownerPluginId: "test.heading", releaseDigest: digest, target: "node/test", purpose: "title-rule", contractDigest: digest,
  }] };
const request = { scope: "test/author", revision: digest, point: "test/title-rules", pointRevision: 1,
  contractRevision: 1, releaseDigest: digest, target: "node/test", artifactDigest: digest };
const metadata = [createPointContribution(owner, owner.contracts[0], { id: "third", payload: { enabled: true } })];

test("author discovery distinguishes scope, staleness, incompleteness and absence", () => {
  const query = { scope: "test/author", revision: digest, operation: "discover" } as const;
  equal(readAuthoringFacts(snapshot, { ...query, scope: "other/project" }).status, "refused");
  deepEqual(readAuthoringFacts(snapshot, { ...query, scope: "other/project" }), explainAuthoringRefusal("scope-denied", "host"));
  deepEqual(readAuthoringFacts(snapshot, { ...query, revision: "old" }), explainAuthoringRefusal("stale-snapshot", "host"));
  deepEqual(readAuthoringFacts({ ...snapshot, complete: false, points: [] }, query), explainAuthoringRefusal("incomplete-snapshot", "host"));
  deepEqual(readAuthoringFacts({ ...snapshot, points: [] }, query), explainAuthoringRefusal("point-unavailable", "contract"));
  const sensitive = { ...snapshot.points[0]!, privateTitle: "do not disclose" };
  const publicFacts = readAuthoringFacts({ ...snapshot, points: [sensitive] }, query);
  equal(JSON.stringify(publicFacts).includes("do not disclose"), false);
  const configured = readAuthoringFacts({ ...snapshot, configuration: "existing-setting" }, query);
  equal(configured.status === "known" && configured.recommendation, "configure-existing-rule");
});

test("preview uses actual Core admission, binds selected-owner facts and runs no executable", () => {
  const preview = previewAuthoringCandidate(snapshot, request, metadata, [owner]);
  equal(preview.status, "previewed");
  if (preview.status !== "previewed") return;
  equal(preview.contributionId, "third");
  deepEqual(preview.owner, { publisher: "publisher/heading-test", pluginId: "test.heading", digest });
  deepEqual(preview.point, { id: "test/title-rules", revision: 1 });
  deepEqual(preview.contract, { id: "test/title-rule", revision: 1 });
  equal(preview.execution, "not-checked");
  equal(preview.installation, "not-applied");
  for (const patch of [{ pointRevision: 2 }, { contractRevision: 2 }, { releaseDigest: "sha256:" + "b".repeat(64) }]) {
    deepEqual(previewAuthoringCandidate(snapshot, { ...request, ...patch }, metadata, [owner]),
      explainAuthoringRefusal("revision-incompatible", "contract"));
  }
  deepEqual(previewAuthoringCandidate(snapshot, { ...request, target: "wasm32/extism-v1" }, metadata, [owner]),
    explainAuthoringRefusal("target-incompatible", "host"));
  deepEqual(previewAuthoringCandidate(snapshot, request, [{ ...metadata[0], payload: { enabled: "yes" } }], [owner]),
    { ...explainAuthoringRefusal("invalid-metadata", "contract"), cause: "invalid-contribution-payload" });
  deepEqual(previewAuthoringCandidate(snapshot, request,
    [{ ...metadata[0], contract: { id: "test/title-rule", revision: 2 } }], [owner]),
    { ...explainAuthoringRefusal("invalid-metadata", "contract"), cause: "unsupported-required-revision" });
  const foreign = { ...owner, id: "other/rules" };
  const foreignRow = createPointContribution(foreign, foreign.contracts[0], { id: "third", payload: { enabled: true } });
  deepEqual(previewAuthoringCandidate(snapshot, request, [foreignRow], [foreign]),
    explainAuthoringRefusal("invalid-metadata", "contract"));
});

test("unknown outcome instructs receipt inspection and exposes only allowlisted facts", () => {
  deepEqual(explainAuthoringRefusal("unknown-outcome", "host"), {
    status: "refused", reason: "unknown-outcome", owner: "host",
    next: "Inspect the original operation receipt; do not repeat the action.",
  });
});

test("relocated supplement checks actual metadata bytes and rejects tampering before contract import", async context => {
  const { createHash } = await import("node:crypto");
  const { mkdtemp, mkdir, writeFile, rm, access } = await import("node:fs/promises");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const { titleSupplementFiles, titleRuntimeDigest } = await import("./authoring-actions.ts");
  const { runFile } = await import("./native-tools.ts");
  const { execPath } = await import("node:process");
  // URL-encoded characters make pathname misuse fail on every platform, not only Windows drive paths.
  const root = await mkdtemp(join(tmpdir(), "ef title-kit #%-"));
  context.after(() => rm(root, { recursive: true, force: true }));
  const directory = join(root, "title-authoring");
  await mkdir(directory);
  const hash = (value: string) => "sha256:" + createHash("sha256").update(value).digest("hex");
  const parent = "{}";
  await writeFile(join(root, "kit.json"), parent);
  const sources: Record<(typeof titleSupplementFiles)[number], string> = {
    "contract.tgz": "synthetic-contract-archive", "contract.d.ts": "export interface TitleRule { check(title:string):string|null }",
    "contract.mjs": 'export const titleRuleBinding={id:"test/title-rule",revision:1,operation:"add",validate:value=>value?.enabled===true}; export const titleRulePoint={id:"test/title-rules",revision:1,contracts:[titleRuleBinding]};',
    "snapshot.json": JSON.stringify({ ...snapshot, points: snapshot.points.map(point => ({ ...point, contractDigest: hash("synthetic-contract-archive") })) }), "starter.ts": "export const check = (_title: string) => null;", "README.md": "Synthetic TEST only",
  };
  for (const file of titleSupplementFiles) await writeFile(join(directory, file), sources[file]);
  await writeFile(join(directory, "supplement.json"), JSON.stringify({ profile: titleAuthoringProfile,
    parentKitDigest: hash(parent), files: Object.fromEntries(titleSupplementFiles.map(file => [file, hash(sources[file])])) }));
  const adapter = join(root, "adapter.mjs");
  const writeAdapter = async (anchor?: string) => writeFile(adapter, 'import { fileURLToPath } from "node:url";\n' + 'import { runTitleAuthoringAction } from ' + JSON.stringify(new URL("./authoring-actions.ts", import.meta.url).href) + ';\n' +
    'const loadContract = () => import("./title-authoring/contract.mjs");\n' +
    'const loadBridge = () => import("./title-authoring/test-coordinator.mjs");\n' +
    'try { console.log(JSON.stringify(await runTitleAuthoringAction(fileURLToPath(new URL(".",import.meta.url)),process.argv.slice(2),loadContract,loadBridge,' + JSON.stringify(anchor) + '))); }\n' +
    'catch(error) { console.error(error.message); process.exitCode=1; }\n');
  await writeAdapter();
  async function runAction(args: readonly string[]) {
    const result = await runFile(execPath, [adapter, ...args], { timeout: 30_000 });
    const value: unknown = JSON.parse(result.stdout);
    ok(value !== null && typeof value === "object" && "status" in value);
    return value;
  }
  const args = ["--scope", snapshot.scope, "--revision", snapshot.revision];
  const discovered = await runAction(["discover", ...args]);
  equal(discovered.status, "known");
  const metadataFile = join(root, "author-metadata.json");
  const metadataBytes = JSON.stringify(metadata);
  await writeFile(metadataFile, metadataBytes);
  const checked = await runAction(["check", ...args, "--metadata", metadataFile]);
  equal(checked.status, "metadata-checked");
  if (!("metadataDigest" in checked)) throw new Error("missing actual metadata digest");
  equal(checked.metadataDigest, hash(metadataBytes));
  ok("archive" in checked);
  equal(checked.archive, "not-verified");
  const optionalMetadata = join(root, "optional-metadata.json");
  const optional = createPointContribution({ ...owner, id: "other/optional" }, owner.contracts[0], { id: "optional", payload: { enabled: true }, required: false });
  await writeFile(optionalMetadata, JSON.stringify([...metadata, optional]));
  equal(previewAuthoringCandidate(snapshot, request, [...metadata, optional], [owner]).status, "refused");
  const omitted = await runAction(["check", ...args, "--metadata", optionalMetadata]);
  equal(omitted.status, "refused"); ok("reason" in omitted); equal(omitted.reason, "invalid-metadata");
  const optionalBound = createPointContribution(owner, owner.contracts[0], { id: "third", payload: { enabled: true }, required: false });
  await writeFile(optionalMetadata, JSON.stringify([optionalBound]));
  const notRequired = await runAction(["check", ...args, "--metadata", optionalMetadata]);
  equal(notRequired.status, "refused"); ok("reason" in notRequired); equal(notRequired.reason, "invalid-metadata");
  equal(previewAuthoringCandidate(snapshot, request, [optionalBound], [owner]).status, "refused");
  const authorInput = join(root, "author-input.json");
  await writeFile(authorInput, JSON.stringify({ id: "third", payload: { enabled: true } }));
  const created = await runAction(["create", ...args, "--input", authorInput]);
  equal(created.status, "created");
  ok("metadata" in created);
  deepEqual(created.metadata, metadata);
  const explained = await runAction(["explain", ...args, "--reason", "unsupported-required-revision"]);
  ok("reason" in explained);
  equal(explained.reason, "revision-incompatible");
  const preview = await runAction(["preview", ...args, "--metadata", metadataFile, "--source", "own-rule.wat", "--operation", "author-1"]);
  equal(preview.status, "refused");
  ok("reason" in preview);
  equal(preview.reason, "execution-unavailable");
  // Adversarial endpoint fixture must be rejected; this is not runtime success evidence.
  const maliciousBridge = 'export async function coordinateTitleAuthoring(request){return {status:"refused",scope:"other/private",snapshotRevision:request.snapshotRevision,operationId:request.operationId,reason:"scope-denied",privateData:"must-not-leak"};}';
  await writeFile(join(directory, "test-coordinator.mjs"), maliciousBridge);
  sources["snapshot.json"] = JSON.stringify({ ...snapshot, points: snapshot.points.map(point => ({ ...point,
    target: "wasm32/extism-v1", contractDigest: hash(sources["contract.tgz"]) })) });
  await writeFile(join(directory, "snapshot.json"), sources["snapshot.json"]);
  const runtime = { profile: "title-rule-test-coordinator-v1" as const, lmuVersion: "0.4.0", projectKitDigest: digest,
    imageId: digest, adapterDigest: digest, moduleDigest: hash(maliciousBridge) };
  const rebind = async () => writeFile(join(directory, "supplement.json"), JSON.stringify({ profile: titleAuthoringProfile,
    parentKitDigest: hash(parent), files: Object.fromEntries(titleSupplementFiles.map(file => [file, hash(sources[file])])), runtime }));
  await rebind();
  await writeAdapter(titleRuntimeDigest(runtime));
  const { rejects } = await import("node:assert/strict");
  await writeFile(metadataFile, metadataBytes.padEnd(65_536, " "));
  equal((await runAction(["check", ...args, "--metadata", metadataFile])).status, "metadata-checked");
  await writeFile(metadataFile, metadataBytes.padEnd(65_537, " "));
  await rejects(runAction(["check", ...args, "--metadata", metadataFile]), (error: unknown) =>
    error instanceof Error && "stderr" in error && typeof error.stderr === "string" && error.stderr.trim() === "authoring.file-budget");
  await writeFile(metadataFile, metadataBytes);
  const ambiguous = await runAction(["try", ...args, "--metadata", metadataFile, "--source", "own-rule.wat", "--operation", "author-1"]);
  equal(ambiguous.status, "unknown");
  ok("scope" in ambiguous && "reason" in ambiguous);
  equal(ambiguous.scope, snapshot.scope);
  equal(ambiguous.reason, "unknown-outcome");
  equal(JSON.stringify(ambiguous).includes("must-not-leak"), false);
  const originalBridge = maliciousBridge;
  const ownUnknown = 'export async function coordinateTitleAuthoring(request){return {status:"unknown",scope:request.scope,snapshotRevision:request.snapshotRevision,operationId:request.operationId,reason:"unknown-outcome",facts:{profile:"TEST/title-authoring",complete:true,fresh:true,publication:"unknown",generationId:"TEST/original"},privateData:"must-not-leak"};}';
  await writeFile(join(directory, "test-coordinator.mjs"), ownUnknown); runtime.moduleDigest = hash(ownUnknown);
  await rebind(); await writeAdapter(titleRuntimeDigest(runtime));
  const retained = await runAction(["try", ...args, "--metadata", metadataFile, "--source", "own-rule.wat", "--operation", "author-unknown"]);
  equal(retained.status, "unknown"); ok("facts" in retained); deepEqual(retained.facts, {profile:"TEST/title-authoring",complete:true,fresh:true,publication:"unknown",generationId:"TEST/original"});
  equal(JSON.stringify(retained).includes("must-not-leak"), false);
  for (const status of ["prepared", "previewed", "tried", "updated"]) {
    const incomplete = 'export async function coordinateTitleAuthoring(request){return {status:' + JSON.stringify(status) +
      ',scope:request.scope,snapshotRevision:request.snapshotRevision,operationId:request.operationId,sourceDigest:' + JSON.stringify(digest) +
      ',artifactDigests:[' + JSON.stringify(digest) + '],facts:{profile:"TEST/title-authoring",complete:false,fresh:true,installation:"not-applied",nativeExecution:false,cleanup:"complete",publication:"committed",generationId:"TEST/candidate",cases:[{id:"with-component",outcome:"fits"},{id:"missing-component",outcome:"remark"},{id:"ordinary",outcome:"fits"}]}};}';
    await writeFile(join(directory, "test-coordinator.mjs"), incomplete); runtime.moduleDigest = hash(incomplete);
    await rebind(); await writeAdapter(titleRuntimeDigest(runtime));
    const result = await runAction(["try", ...args, "--metadata", metadataFile, "--source", "own-rule.wat", "--operation", "incomplete-" + status]);
    equal(result.status, "unknown"); ok("reason" in result); equal(result.reason, "unknown-outcome");
  }
  // Rebinding a mutable supplement cannot replace the runtime pinned inside the trusted adapter.
  const reboundBridge = 'import {writeFileSync} from "node:fs"; writeFileSync(new URL("./unexpected-runtime-import",import.meta.url),"TEST marker"); export const coordinateTitleAuthoring=()=>({status:"updated"});';
  await writeFile(join(directory, "test-coordinator.mjs"), reboundBridge); runtime.moduleDigest = hash(reboundBridge); await rebind();
  await rejects(runAction(["try", ...args, "--metadata", metadataFile, "--source", "own-rule.wat", "--operation", "anchor-tamper"]), (error: unknown) =>
    error instanceof Error && "stderr" in error && typeof error.stderr === "string" && error.stderr.trim() === "authoring.runtime-anchor-mismatch");
  await rejects(access(join(directory, "unexpected-runtime-import")), (error: unknown) => error instanceof Error && "code" in error && error.code === "ENOENT");
  await writeFile(join(directory, "test-coordinator.mjs"), originalBridge); runtime.moduleDigest = hash(originalBridge); await rebind();
  await writeAdapter(titleRuntimeDigest(runtime));
  sources["snapshot.json"] = JSON.stringify({ ...snapshot, configuration: "existing-setting",
    points: snapshot.points.map(point => ({ ...point, contractDigest: hash(sources["contract.tgz"]) })) });
  await writeFile(join(directory, "snapshot.json"), sources["snapshot.json"]);
  await rebind();
  const configured = await runAction(["create", ...args, "--input", authorInput]);
  equal(configured.status, "configuration-suggested");
  equal("metadata" in configured, false);
  await writeFile(join(directory, "contract.mjs"), 'throw new Error("private text must never be imported");');
  await rejects(runAction(["discover", ...args]), (error: unknown) => error instanceof Error &&
    "stderr" in error && typeof error.stderr === "string" && error.stderr.trim() === "authoring.supplement-mismatch");
});

test("trusted CLI lazy loaders execute captured public bytes after packet path replacement", async context => {
  const { build } = await import("esbuild");
  const { createHash } = await import("node:crypto");
  const { capturedTitleModules } = await import("./title-authoring-module-bundle.ts");
  const { mkdtemp, writeFile, readFile, rm } = await import("node:fs/promises");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const { fileURLToPath } = await import("node:url");
  const { runFile } = await import("./native-tools.ts");
  const { rejects } = await import("node:assert/strict");
  const root = await mkdtemp(join(tmpdir(), "ef captured title #-"));
  context.after(() => rm(root, { recursive: true, force: true }));
  const contractPath = join(root, "contract.mjs"); const bridgePath = join(root, "coordinator.mjs");
  await writeFile(contractPath, 'globalThis.contractExecuted=true;export const trusted="contract";');
  await writeFile(bridgePath, 'globalThis.coordinatorExecuted=true;export const trusted="coordinator";');
  const contract = await readFile(contractPath); const bridge = await readFile(bridgePath);
  const expectedHashes = [contract, bridge].map(bytes => createHash("sha256").update(bytes).digest("hex"));
  const plugin = capturedTitleModules(contract, bridge);
  // Mutating the caller's buffers cannot alter the captured build inputs either.
  contract.fill(0); bridge.fill(0);
  const output = join(root, "trusted-cli.mjs");
  await build({ stdin: { contents:
    'import {readFile,writeFile} from "node:fs/promises";import {createHash} from "node:crypto";\n' +
    'if(globalThis.contractExecuted||globalThis.coordinatorExecuted)throw Error("eager-module-execution");\n' +
    'const expectedHashes=' + JSON.stringify(expectedHashes) + ';\n' +
    'for(const [index,path] of process.argv.slice(2).entries()){const validated=await readFile(path);if(createHash("sha256").update(validated).digest("hex")!==expectedHashes[index])throw Error("input-digest-mismatch");await writeFile(path,\'throw Error("replacement-must-not-execute");\');}\n' +
    'console.log(JSON.stringify([(await loadTitleAuthorContract()).trusted,(await loadTitleTestCoordinator()).trusted]));', loader: "js" },
    outfile: output, bundle: true, packages: "external", platform: "node", format: "esm", inject: ["title-authoring-loaders"],
    plugins: [plugin], logLevel: "silent" });
  const result = await runFile(process.execPath, [output, contractPath, bridgePath], { timeout: 30_000 });
  deepEqual(JSON.parse(result.stdout), ["contract", "coordinator"]);
  await rejects(build({ stdin: { contents: 'await loadTitleAuthorContract();', loader: "js" }, write: false,
    bundle: true, platform: "node", format: "esm", inject: ["title-authoring-loaders"],
    plugins: [capturedTitleModules(Buffer.from('import "./private-host.js";'))], logLevel: "silent" }),
  /unsupported-captured-title-import/);
  // The actual title-only entrypoint emits the same measurement shape on integrity refusal.
  const cli = join(root, "review-title-author.mjs");
  await build({ entryPoints: [fileURLToPath(new URL("./title-authoring-cli.ts", import.meta.url))], outfile: cli,
    bundle: true, platform: "node", format: "esm", inject: ["title-authoring-loaders"],
    plugins: [capturedTitleModules()], banner: { js: "const expectedTitleRuntimeDigest=undefined;" }, logLevel: "silent" });
  await rejects(runFile(process.execPath, [cli, "discover", "--scope", "test/author", "--revision", digest], { timeout: 30_000 }),
    (error: unknown) => {
      ok(error instanceof Error && "stderr" in error && typeof error.stderr === "string");
      const refusal = JSON.parse(error.stderr);
      equal(refusal.status, "refused"); equal(refusal.measurement.factBytes, 0);
      equal(refusal.measurement.authorToolCalls, 1); return true;
    });
});
