import { matchPointContributions } from "@extension-foundation/core";
import { readTitlePlanProjection } from "../../fixtures/packaged-artifact/title-host-policy.ts";
import { titleRulePoint } from "../../fixtures/packaged-artifact/title-rule-contract.ts";
import assert from "node:assert/strict";
import { readFile, writeFile, mkdir, readdir, symlink, link } from "node:fs/promises";
import { isAbsolute, join } from "node:path";
import { env, execPath } from "node:process";
import type { TitleAuthoringAuthorityFacts, TitleAuthoringOwnerResult, TitleAuthoringCloseResult, TitleAuthoringPublication, TitleAuthoringApprovalPreview, TitleAuthoringSnapshotRaceInputs } from "../../fixtures/packaged-artifact/title-authoring-session.ts";
import { runFile, sha256 } from "./native-tools.ts";

/** Install typed finite driver into the existing cold title Host; no fixture implementation import. */
export async function installTitleAuthoringDriver(repository: string, host: string) {
  const source = await readFile(join(repository, "fixtures/composed-review-consumer/title-authoring-session.ts"), "utf8");
  await writeFile(join(host, "src/title-authoring-session.ts"), source.replaceAll(
    '"../../tests/fixtures/packaged-artifact/title-authoring-session.js"', '"./title-authoring-contract.js"'), { flag: "wx" });
  await writeFile(join(host, "src/title-authoring-contract.ts"),
    (await readFile(join(repository, "tests/fixtures/packaged-artifact/title-authoring-session.ts"), "utf8")).replaceAll('"./title-host-policy.js"', '"./title-host.js"'), { flag: "wx" });
  const chainInputsPath = join(host, "src/title-chain-inputs.ts");
  const chainInputs = await readFile(join(repository, "tests/fixtures/packaged-artifact/title-chain-inputs.ts"));
  try { assert.deepEqual(await readFile(chainInputsPath), chainInputs); }
  catch (cause) { if (cause instanceof Error && "code" in cause && cause.code === "ENOENT") await writeFile(chainInputsPath, chainInputs, { flag: "wx" }); else throw cause; }
  await writeFile(join(host, "qualification/title-authoring-http.ts"),
    await readFile(join(repository, "fixtures/composed-review-consumer/qualification/title-authoring-http.ts")), { flag: "wx" });
  const driver = await readFile(join(repository, "fixtures/composed-review-consumer/qualification/title-authoring-driver.ts"), "utf8");
  await writeFile(join(host, "qualification/title-authoring-driver.ts"), driver.replaceAll('"../../../tests/fixtures/packaged-artifact/title-test-runtime-adapter.js"', '"./run-title-adapter.js"').replaceAll('"../../../tests/fixtures/packaged-artifact/title-authoring-session.js"', '"../title-authoring-contract.js"').replaceAll('"../', '"../src/'), { flag: "wx" });
  await writeFile(join(host, "qualification/title-authoring.tsconfig.json"), JSON.stringify({
    compilerOptions: { target: "ES2024", module: "NodeNext", moduleResolution: "NodeNext", lib: ["ES2024"], types: ["node"],
      strict: true, noUncheckedIndexedAccess: true, exactOptionalPropertyTypes: true, skipLibCheck: false,
      noEmitOnError: true, rootDir: "..", outDir: "../title-authoring-output", declaration: true },
    files: ["title-authoring-driver.ts", "run-title-adapter.ts"],
  }, null, 2), { flag: "wx" });
  const checked = await runFile(execPath, [join(host, "node_modules/typescript/bin/tsc"), "--project",
    "qualification/title-authoring.tsconfig.json", "--listFiles", "--pretty", "false"],
    { cwd: host, timeout: 60_000, maxBuffer: 4 * 1024 * 1024 }).catch(async (cause: unknown) => {
      const artifacts = env.EF_QUALIFICATION_ARTIFACT_DIR;
      const directory = artifacts !== undefined && isAbsolute(artifacts) ? artifacts : join(host, "qualification");
      await mkdir(directory, { recursive: true });
      const failure = cause !== null && typeof cause === "object" ? cause : {};
      const output = (key: string) => { const value: unknown = Reflect.get(failure, key);
        return typeof value === "string" ? value.slice(0, 65536).replaceAll(host, "<installed-title-authoring>") : ""; };
      await writeFile(join(directory, "title-authoring-typecheck-failure.json"), JSON.stringify({ phase: "installed-title-authoring-typecheck",
        stdout: output("stdout"), stderr: output("stderr"),
        driver: sha256(await readFile(join(host, "qualification/title-authoring-driver.ts"))),
        configuration: sha256(await readFile(join(host, "qualification/title-authoring.tsconfig.json"))),
      }), { mode: 0o600 });
      throw cause;
    });
  const compilerInputs = checked.stdout.trim().split(/\r?\n/u);
  assert.ok(compilerInputs.every(path => path.startsWith(host + "/")), "Installed TEST driver must use only its cold Host cohort");
  const modulePath = join(host, "title-authoring-output/qualification/title-authoring-driver.js");
  return Object.freeze({ modulePath, moduleDigest: sha256(await readFile(modulePath)), compilerInputs });
}

/** Parent-only TEST signing endpoint. No signing keys or publication adapters enter the child. */
export async function openTitleAuthoringPublisher(input: {
  readonly scope: string;
  readonly snapshotRevision: () => string;
  readonly publish: (captured: TitleAuthoringPublication) => Promise<readonly import("../../fixtures/packaged-artifact/title-chain-inputs.ts").SerializedTitleArtifact[]>;
}) {
  const { createServer } = await import("node:http");
  const { randomBytes } = await import("node:crypto");
  const nonce = randomBytes(32).toString("hex");
  let original: { key: string; result: Promise<readonly import("../../fixtures/packaged-artifact/title-chain-inputs.ts").SerializedTitleArtifact[]> } | undefined;
  const server = createServer(async (request, response) => {
    const reply = (status: number, body: unknown) => { response.writeHead(status, { "content-type": "application/json" }); response.end(JSON.stringify(body)); };
    if (request.method !== "POST" || request.url !== "/prepare" || request.headers.authorization !== "Bearer " + nonce) { reply(403, { reason: "scope-denied" }); return; }
    try {
      let body = "";
      for await (const chunk of request) { body += String(chunk); if (Buffer.byteLength(body) > 512 * 1024) { reply(413, { reason: "source-budget" }); return; } }
      const value: unknown = JSON.parse(body);
      if (value === null || typeof value !== "object" || !("source" in value) || typeof value.source !== "string" ||
          !("digest" in value) || !("operationId" in value) || typeof value.operationId !== "string" ||
          !/^[A-Za-z0-9/_-]{1,96}$/u.test(value.operationId) || !("scope" in value) || value.scope !== input.scope ||
          !("snapshotRevision" in value) || value.snapshotRevision !== input.snapshotRevision() ||
          Buffer.byteLength(value.source) < 1 || Buffer.byteLength(value.source) > 4096 || sha256(Buffer.from(value.source)) !== value.digest ||
          !("metadata" in value) || typeof value.metadata !== "string" || !("metadataDigest" in value) ||
          Buffer.byteLength(value.metadata) < 1 || Buffer.byteLength(value.metadata) > 65536 || sha256(Buffer.from(value.metadata)) !== value.metadataDigest) {
        reply(400, { reason: "invalid-source-capture" }); return;
      }
      const declarations: unknown = JSON.parse(value.metadata);
      const admission = matchPointContributions(declarations, [titleRulePoint]);
      if (!admission.ok || admission.selected.length !== 1 || admission.omitted.length !== 0 || admission.selected[0]?.id !== "test/bug-component") {
        reply(400, { reason: "invalid-metadata" }); return;
      }
      const captured: TitleAuthoringPublication = Object.freeze({ source: value.source, digest: String(value.digest), metadata: value.metadata,
        metadataDigest: String(value.metadataDigest), operationId: value.operationId, scope: input.scope, snapshotRevision: String(value.snapshotRevision) });
      const key = JSON.stringify(captured);
      if (original !== undefined && original.key !== key) { reply(409, { reason: "candidate-payload-mismatch" }); return; }
      original ??= { key, result: input.publish(captured) };
      reply(200, { artifacts: await original.result });
    } catch { reply(503, { reason: "publication-unavailable" }); }
  });
  server.requestTimeout = 600_000;
  await new Promise<void>((resolve, reject) => { server.once("error", reject); server.listen(0, "127.0.0.1", resolve); });
  const address = server.address();
  assert.ok(address !== null && typeof address === "object");
  return Object.freeze({ url: `http://127.0.0.1:${address.port}/prepare`, nonce,
    close: () => new Promise<void>((resolve, reject) => server.close(error => error === undefined ? resolve() : reject(error))) });
}

/** Specialized long-lived TEST service, following the existing registry fixture process ownership. */
export async function startTitleAuthoringDriver(host: string, input: {
  readonly initial: readonly import("../../fixtures/packaged-artifact/title-chain-inputs.ts").SerializedTitleArtifact[];
  readonly tools: import("@extension-foundation/node-artifact").NodeArtifactTools;
  readonly stagingRoot: string; readonly authorRoot: string; readonly scratchRoot: string;
  readonly imageId: `sha256:${string}`; readonly cleanupJournalRoot: string; readonly dockerPath: string; readonly dockerUseSudo: boolean;
  readonly cancellationProbe?: true;
  readonly snapshotRevision: string; readonly publisher: { readonly url: string; readonly nonce: string };
}) {
  const { spawn } = await import("node:child_process");
  const { randomBytes, randomUUID } = await import("node:crypto");
  const { setTimeout: delay } = await import("node:timers/promises");
  const nonce = randomBytes(32).toString("hex");
  const ownerNonce = randomBytes(32).toString("hex");
  const prefix = input.cancellationProbe ? "title-cancellation" : "title-authoring";
  const configPath = join(host, prefix + "-private.json");
  const readyPath = join(host, prefix + "-ready.json");
  const capabilityPath = join(host, prefix + "-capability.json");
  await writeFile(configPath, JSON.stringify({ ...input, nonce, ownerNonce, readyPath }), { flag: "wx", mode: 0o600 });
  const entry = join(host, prefix + "-entry.mjs");
  await writeFile(entry, `import {readFile,writeFile} from "node:fs/promises";
import {openTitleAuthoringDriver,createTitleAuthoringRuntime,titleAuthoringPublisherClient,serveTitleAuthoringDriver} from "./title-authoring-output/qualification/title-authoring-driver.js";
const input=JSON.parse(await readFile(${JSON.stringify(configPath)},"utf8"));
const runtime=await createTitleAuthoringRuntime(input);
const initial=input.initial.map(({signatureBytes,...facts})=>({...facts,signatureBundle:Uint8Array.from(signatureBytes)}));
let held=false,guestCalls=0,released=false;
const barrier=Promise.withResolvers();
const probe={inspect:()=>({held,guestCalls}),release:()=>{released=true;barrier.resolve();}};
const afterGuest=async()=>{guestCalls++;if(!released){held=true;try{await barrier.promise;}finally{held=false;}}};
const session=await openTitleAuthoringDriver({...input,initial,runtime,snapshotRevision:()=>input.snapshotRevision,publishSource:titleAuthoringPublisherClient(input.publisher),...(input.cancellationProbe?{afterGuest}:{})});
const server=await serveTitleAuthoringDriver(session,{scope:"example/publishing",nonce:input.nonce,ownerNonce:input.ownerNonce,...(input.cancellationProbe?{cancellationProbe:probe}:{})});
await writeFile(input.readyPath,JSON.stringify({url:server.url,pid:process.pid}),{flag:"wx",mode:0o600});
process.once("SIGTERM",()=>{void server.close().then(()=>process.exit(0),()=>process.exit(1));});
`, { flag: "wx" });
  const child = spawn(execPath, [entry], { cwd: host, stdio: ["ignore", "ignore", "pipe"] });
  let ended = false;
  let failed = false;
  let stderr = "";
  child.stderr.on("data", (chunk: Buffer) => { stderr = (stderr + chunk.toString("utf8")).slice(-4096); });
  const closed = new Promise<void>(resolve => { child.once("error", () => { failed = true; }); child.once("close", () => { ended = true; resolve(); }); });
  try {
    let ready: { url: string; pid: number } | undefined;
    for (let attempt = 0; attempt < 1200; attempt++) {
      if (ended || failed) throw new Error("title-authoring-driver-start-failed");
      try { ready = JSON.parse(await readFile(readyPath, "utf8")) as { url: string; pid: number }; break; }
      catch (cause) { if (!(cause instanceof Error && "code" in cause && cause.code === "ENOENT")) throw cause; }
      await delay(50);
    }
    assert.ok(ready !== undefined && ready.pid === child.pid && /^http:\/\/127\.0\.0\.1:\d+$/u.test(ready.url));
    await writeFile(capabilityPath, JSON.stringify({ url: ready.url, nonce }), { flag: "wx", mode: 0o600 });
    const bridgePath = join(host, input.cancellationProbe ? "cancellation-coordinator.mjs" : "test-coordinator.mjs");
    // Public author capability only: the delivered module must not read the private owner tree.
    await writeFile(bridgePath, `const capability=Object.freeze(${JSON.stringify({ url: ready.url, nonce })});
export async function coordinateTitleAuthoring(request){
const response=await fetch(capability.url+"/"+request.action,{method:"POST",headers:{authorization:"Bearer "+capability.nonce,"content-type":"application/json"},body:JSON.stringify(request),signal:AbortSignal.timeout(600000)});
return response.json();
}
export async function inspectTitleAuthoringOperation(request){
const query=new URLSearchParams({action:request.action,operationId:request.operationId,scope:request.scope});
return (await fetch(capability.url+"/inspect?"+query,{headers:{authorization:"Bearer "+capability.nonce},signal:AbortSignal.timeout(10000)})).json();
}
`, { flag: "wx" });
    const url = ready.url;
    return Object.freeze({ url, processId: ready.pid, bridgePath, bridgeDigest: sha256(await readFile(bridgePath)),
      inspect: async () => (await fetch(url + "/inspect", { headers: { authorization: "Bearer " + nonce } })).json(),
      ownerHead: async () => {
        const response = await fetch(url + "/owner/head", { headers: { authorization: "Bearer " + ownerNonce }, signal: AbortSignal.timeout(10000) });
        assert.equal(response.status, 200); return readTitleAuthoringAuthority(await response.json());
      },
      ownerPrepared: async () => {
        const response = await fetch(url + "/owner/prepared", { headers: { authorization: "Bearer " + ownerNonce }, signal: AbortSignal.timeout(10000) });
        assert.equal(response.status, 200);
        const result: unknown = await response.json();
        assert.ok(result !== null && typeof result === "object" && "status" in result);
        if (result.status !== "known") return { status: "refused" as const, reason: "candidate-not-prepared" };
        assert.ok("preview" in result);
        return { status: "known" as const, preview: readTitleAuthoringApprovalPreview(result.preview) };
      },
      ownerApprovePrepared: async (attemptId: string, preview: TitleAuthoringApprovalPreview) => {
        const response = await fetch(url + "/owner/approve", { method: "POST", headers: { authorization: "Bearer " + ownerNonce,
          "content-type": "application/json" }, body: JSON.stringify({ attemptId, preview }), signal: AbortSignal.timeout(10000) });
        assert.equal(response.status, 200);
        const result: unknown = await response.json();
        assert.ok(result !== null && typeof result === "object" && "status" in result);
        if (result.status !== "approved") return { status: "refused" as const, reason: "owner-confirmation-stale" };
        assert.ok("attemptId" in result && result.attemptId === attemptId && "generationId" in result && result.generationId === preview.candidate.generationId);
        return { status: "approved" as const, attemptId, generationId: preview.candidate.generationId };
      },
      assertAuthorCannotCancel: async (invocationId: string, expectedGenerationId: string) => {
        const response = await fetch(url + "/owner/cancel", { method: "POST", headers: { authorization: "Bearer " + nonce,
          "content-type": "application/json" }, body: JSON.stringify({ invocationId, expectedGenerationId }) });
        assert.equal(response.status, 404); const value: unknown = await response.json();
        assert.ok(value !== null && typeof value === "object" && "reason" in value && value.reason === "unsupported-command");
      },
      ownerInvocationState: async () => {
        const response = await fetch(url + "/owner/invocations", { headers: { authorization: "Bearer " + ownerNonce } });
        assert.equal(response.status, 200); const result: unknown = await response.json();
        assert.ok(result !== null && typeof result === "object" && "active" in result && Array.isArray(result.active) && result.active.length <= 4 &&
          result.active.every(entry => entry !== null && typeof entry === "object" && typeof entry.invocationId === "string" &&
            typeof entry.generationId === "string" && typeof entry.started === "boolean" && typeof entry.aborted === "boolean"));
        return { active: result.active as readonly { readonly invocationId: string; readonly generationId: string; readonly started: boolean; readonly aborted: boolean }[] };
      },
      ownerProbeState: async () => {
        const response = await fetch(url + "/owner/cancel-probe", { headers: { authorization: "Bearer " + ownerNonce } });
        assert.equal(response.status, 200); const result: unknown = await response.json();
        assert.ok(result !== null && typeof result === "object" && "held" in result && typeof result.held === "boolean" &&
          "guestCalls" in result && typeof result.guestCalls === "number" && Number.isSafeInteger(result.guestCalls) && result.guestCalls >= 0);
        return { held: result.held, guestCalls: result.guestCalls };
      },
      ownerProbeRelease: async () => { const response = await fetch(url + "/owner/cancel-probe-release", {
        method: "POST", headers: { authorization: "Bearer " + ownerNonce } }); assert.equal(response.status, 200); },
      ownerInvoke: async (expectedGenerationId: string, title: string, signal: AbortSignal): Promise<TitleAuthoringOwnerResult> => {
        if (signal.aborted) return { status: "refused", reason: "owner-invocation-refused" };
        const invocationId = randomUUID();
        let cancellation: Promise<unknown> | undefined;
        const cancel = () => { cancellation ??= fetch(url + "/owner/cancel", { method: "POST",
          headers: { authorization: "Bearer " + ownerNonce, "content-type": "application/json" },
          body: JSON.stringify({ invocationId, expectedGenerationId }), signal: AbortSignal.timeout(10000) }).then(async response => { await response.arrayBuffer(); }).catch(() => undefined); };
        signal.addEventListener("abort", cancel, { once: true });
        try {
          if (signal.aborted) cancel();
          // The caller's AbortSignal cancels child execution, never the main observation transport.
          const response = await fetch(url + "/owner/invoke", { method: "POST", headers: { authorization: "Bearer " + ownerNonce,
            "content-type": "application/json" }, body: JSON.stringify({ invocationId, expectedGenerationId, title }) });
          const value: unknown = await response.json();
          assert.ok(value !== null && typeof value === "object" && "status" in value);
          if (value.status !== "returned") return { status: "refused", reason: "reason" in value && value.reason === "stale-generation" ? "stale-generation" : "owner-invocation-refused" };
          assert.ok("generationId" in value && value.generationId === expectedGenerationId && "value" in value && Array.isArray(value.value) &&
            value.value.length <= 8 && value.value.every(text => typeof text === "string" && text.length <= 160));
          return { status: "returned", generationId: expectedGenerationId, value: Object.freeze([...value.value] as string[]) };
        } finally { signal.removeEventListener("abort", cancel); await cancellation; }
      },
      close: async () => {
        if (ended) { assert.equal(child.exitCode, 0, "TEST child must terminate successfully"); assert.equal(stderr, "", "TEST child must not fail silently"); return; }
        const response = await fetch(url + "/close", { method: "POST", headers: { authorization: "Bearer " + ownerNonce }, signal: AbortSignal.timeout(600_000) });
        assert.equal(response.status, 200);
        const result: unknown = await response.json();
        assert.ok(result !== null && typeof result === "object" && "status" in result && result.status === "closed" && "cleanup" in result &&
          result.cleanup !== null && typeof result.cleanup === "object" && "complete" in result.cleanup && typeof result.cleanup.complete === "boolean" &&
          "settled" in result.cleanup && typeof result.cleanup.settled === "boolean" && "debts" in result.cleanup && Array.isArray(result.cleanup.debts) &&
          "reports" in result.cleanup && Array.isArray(result.cleanup.reports));
        const stopped = await Promise.race([closed.then(() => true), delay(3000, undefined, { ref: false }).then(() => false)]);
        assert.equal(stopped, true, "TEST service did not physically terminate after drain");
        assert.equal(child.exitCode, 0, "TEST child must terminate successfully");
        return result as TitleAuthoringCloseResult;
      } });
  } catch (cause) { child.kill("SIGTERM"); await closed; throw cause; }
}

/** Validate the private real Host response once; consumers never cast a fabricated candidate. */
export function readTitleAuthoringAuthority(value: unknown): TitleAuthoringAuthorityFacts {
  const object = (input: unknown): input is Record<string, unknown> => input !== null && typeof input === "object" && !Array.isArray(input);
  const text = (input: unknown): input is string => typeof input === "string" && input.length > 0 && input.length <= 256;
  assert.ok(object(value) && object(value.head) && text(value.head.generationId) && text(value.head.revision) &&
    object(value.candidate) && value.candidate.generationId === value.head.generationId && text(value.candidate.closureId) &&
    value.candidate.profile === "cooperative-operation-v1" && object(value.candidate.contract) &&
    value.candidate.contract.id === "test/isolated-title-review" && value.candidate.contract.revision === "1" &&
    Array.isArray(value.artifacts) && value.artifacts.length >= 1 && value.artifacts.length <= 3 &&
    value.artifacts.every(digest => typeof digest === "string" && /^sha256:[a-f0-9]{64}$/u.test(digest)) && text(value.configurationRevision));
  return Object.freeze({ head: Object.freeze({ generationId: value.head.generationId, revision: value.head.revision }),
    candidate: Object.freeze({ generationId: value.head.generationId, closureId: value.candidate.closureId,
      contract: Object.freeze({ id: "test/isolated-title-review", revision: "1" }), profile: "cooperative-operation-v1" }),
    artifacts: Object.freeze([...value.artifacts] as string[]), configurationRevision: value.configurationRevision, plan: readTitlePlanProjection(value.plan) });
}

/** Private owner draft preview, projected without source bytes or author capabilities. */
export function readTitleAuthoringApprovalPreview(value: unknown): TitleAuthoringApprovalPreview {
  const object = (input: unknown): input is Record<string, unknown> => input !== null && typeof input === "object" && !Array.isArray(input);
  const text = (input: unknown): input is string => typeof input === "string" && input.length > 0 && input.length <= 4096;
  const digest = (input: unknown): input is string => typeof input === "string" && /^sha256:[a-f0-9]{64}$/u.test(input);
  assert.ok(object(value) && value.profile === "TEST/title-authoring" && text(value.scope) && text(value.snapshotRevision) &&
    digest(value.sourceDigest) && digest(value.metadataDigest) && digest(value.planDigest) && text(value.configurationRevision) &&
    Array.isArray(value.artifactDigests) && value.artifactDigests.length >= 1 && value.artifactDigests.length <= 3 && value.artifactDigests.every(digest) &&
    object(value.candidate) && text(value.candidate.generationId) && digest(value.candidate.closureId) && value.candidate.profile === "cooperative-operation-v1" &&
    object(value.candidate.contract) && value.candidate.contract.id === "test/isolated-title-review" && value.candidate.contract.revision === "1" &&
    object(value.owner) && text(value.owner.domainId) && text(value.owner.basis) && object(value.owner.head) && text(value.owner.head.generationId) && text(value.owner.head.revision) &&
    Array.isArray(value.cases) && value.cases.length <= 3 && value.cases.every(row => object(row) &&
      ["with-component", "missing-component", "ordinary"].includes(String(row.id)) && ["fits", "remark"].includes(String(row.outcome))));
  return Object.freeze({ profile: "TEST/title-authoring", scope: value.scope, snapshotRevision: value.snapshotRevision,
    sourceDigest: value.sourceDigest, metadataDigest: value.metadataDigest, planDigest: value.planDigest,
    artifactDigests: Object.freeze([...value.artifactDigests] as string[]), configurationRevision: value.configurationRevision,
    plan: readTitlePlanProjection(value.plan), cases: Object.freeze(value.cases.map(row => Object.freeze({ id: row.id, outcome: row.outcome }))) as TitleAuthoringApprovalPreview["cases"],
    candidate: Object.freeze({ generationId: value.candidate.generationId, closureId: value.candidate.closureId,
      profile: "cooperative-operation-v1", contract: Object.freeze({ id: "test/isolated-title-review", revision: "1" }) }),
    owner: Object.freeze({ domainId: value.owner.domainId, basis: value.owner.basis,
      head: Object.freeze({ generationId: value.owner.head.generationId, revision: value.owner.head.revision }) }) });
}

/** Reverify the retained signed capture in a fresh TEST run; never repeat compilation/signing. */
export async function qualifyTitleAuthoringSnapshotRace(host: string, directory: string, input: {
  readonly initial: TitleAuthoringSnapshotRaceInputs["initial"];
  readonly publication: TitleAuthoringSnapshotRaceInputs["publication"];
  readonly tools: TitleAuthoringSnapshotRaceInputs["tools"];
  readonly imageId: `sha256:${string}`; readonly dockerPath: string; readonly dockerUseSudo: boolean;
}) {
  assert.equal(sha256(Buffer.from(input.publication.captured.source)), input.publication.captured.digest);
  assert.equal(sha256(Buffer.from(input.publication.captured.metadata)), input.publication.captured.metadataDigest);
  const authorRoot = join(directory, "author");
  const scratchRoot = join(directory, "native");
  const stagingRoot = join(directory, "staging");
  const cleanupJournalRoot = join(directory, "cleanup-journal");
  for (const path of [authorRoot, scratchRoot, stagingRoot, cleanupJournalRoot]) await mkdir(path, { recursive: true });
  await writeFile(join(authorRoot, "rule.wat"), input.publication.captured.source, { flag: "wx" });
  await writeFile(join(authorRoot, "declarations.json"), input.publication.captured.metadata, { flag: "wx" });
  const reportPath = join(directory, "snapshot-race-report.json");
  const config: TitleAuthoringSnapshotRaceInputs = { ...input, authorRoot, scratchRoot, stagingRoot, cleanupJournalRoot, reportPath };
  const configPath = join(directory, "snapshot-race-inputs.json");
  await writeFile(configPath, JSON.stringify(config), { flag: "wx", mode: 0o600 });
  await writeFile(join(host, "qualification/title-authoring-snapshot-entry.ts"), `import assert from "node:assert/strict";
import {readFile,writeFile} from "node:fs/promises";
import {observeTitleAuthoringSnapshotRace,createTitleAuthoringRuntime} from "./title-authoring-driver.js";
import type {TitleAuthoringSnapshotRaceInputs} from "../src/title-authoring-contract.js";
const input=JSON.parse(await readFile(${JSON.stringify(configPath)},"utf8")) as TitleAuthoringSnapshotRaceInputs;
const requests=(artifacts:TitleAuthoringSnapshotRaceInputs["initial"])=>artifacts.map(({signatureBytes,...facts})=>({...facts,signatureBundle:Uint8Array.from(signatureBytes)}));
const runtime=await createTitleAuthoringRuntime(input);
const original=input.publication.captured;
const observed=await observeTitleAuthoringSnapshotRace({initial:requests(input.initial),tools:input.tools,stagingRoot:input.stagingRoot,authorRoot:input.authorRoot,runtime,
snapshotRevision:()=>original.snapshotRevision,publishSource:async captured=>{
assert.equal(captured.scope,original.scope);assert.equal(captured.snapshotRevision,original.snapshotRevision);
assert.equal(captured.source,original.source);assert.equal(captured.digest,original.digest);
assert.equal(captured.metadata,original.metadata);assert.equal(captured.metadataDigest,original.metadataDigest);
return requests(input.publication.artifacts);
}},{sourcePath:"rule.wat",metadataPath:"declarations.json",scope:original.scope,snapshotRevision:original.snapshotRevision});
await writeFile(input.reportPath,JSON.stringify(observed),{flag:"wx"});
console.log(JSON.stringify(observed));
`, { flag: "wx" });
  await writeFile(join(host, "qualification/title-authoring-snapshot.tsconfig.json"), JSON.stringify({
    extends: "./title-authoring.tsconfig.json", files: ["title-authoring-snapshot-entry.ts", "run-title-adapter.ts"],
  }, null, 2), { flag: "wx" });
  const checked = await runFile(execPath, [join(host, "node_modules/typescript/bin/tsc"), "--project", "qualification/title-authoring-snapshot.tsconfig.json",
    "--listFiles", "--pretty", "false"], { cwd: host, timeout: 60_000, maxBuffer: 4 * 1024 * 1024 });
  const compilerInputs = checked.stdout.trim().split(/\r?\n/u);
  assert.ok(compilerInputs.every(path => path.startsWith(host + "/")));
  const executed = await runFile(execPath, ["title-authoring-output/qualification/title-authoring-snapshot-entry.js"],
    { cwd: host, timeout: 600_000, maxBuffer: 131072 });
  assert.equal(executed.stderr, "");
  const observed: unknown = JSON.parse(executed.stdout);
  assert.ok(observed !== null && typeof observed === "object" && "status" in observed && observed.status === "passed");
  assert.deepEqual(await readdir(scratchRoot), []); assert.deepEqual(await readdir(stagingRoot), []);
  assert.deepEqual(await readdir(join(cleanupJournalRoot, "pending")), []);
  return Object.freeze({ observed, compilerInputs, reportDigest: sha256(await readFile(reportPath)),
    publication: { sourceDigest: input.publication.captured.digest, metadataDigest: input.publication.captured.metadataDigest,
      artifacts: input.publication.artifacts.map(artifact => artifact.digest) } });
}

/** Joined owner Signal proof between real native guests; not a claim of an in-guest VM kill. */
export async function qualifyTitleAuthoringCancellation(host: string, directory: string, input: Pick<Parameters<typeof startTitleAuthoringDriver>[1],
  "initial" | "tools" | "imageId" | "dockerPath" | "dockerUseSudo" | "snapshotRevision" | "publisher">) {
  const { setTimeout: delay } = await import("node:timers/promises");
  const authorRoot = join(directory, "author"); const scratchRoot = join(directory, "native");
  const stagingRoot = join(directory, "staging"); const cleanupJournalRoot = join(directory, "cleanup-journal");
  for (const path of [authorRoot, scratchRoot, stagingRoot, cleanupJournalRoot]) await mkdir(path, { recursive: true });
  const driver = await startTitleAuthoringDriver(host, { ...input, authorRoot, scratchRoot, stagingRoot, cleanupJournalRoot, cancellationProbe: true });
  let running: ReturnType<typeof driver.ownerInvoke> | undefined;
  let controller: AbortController | undefined;
  let cleanup: Awaited<ReturnType<typeof driver.close>>;
  const poll = async (condition: () => Promise<boolean>) => {
    for (let turn = 0; turn < 3000; turn++) { if (await condition()) return; await delay(10); }
    throw new Error("title-owner-cancellation-barrier-timeout");
  };
  try {
    const initial = await driver.ownerHead();
    const preaborted = new AbortController(); preaborted.abort();
    assert.equal((await driver.ownerInvoke(initial.head.generationId, "[BUG] Empty title", preaborted.signal)).status, "refused");
    assert.deepEqual(await driver.ownerInvocationState(), { active: [] });
    assert.deepEqual(await driver.ownerProbeState(), { held: false, guestCalls: 0 });
    assert.deepEqual(await readdir(join(cleanupJournalRoot, "settled")), []);
    controller = new AbortController(); let observedTerminal = false;
    running = driver.ownerInvoke(initial.head.generationId, "[BUG] Empty title", controller.signal);
    void running.then(() => { observedTerminal = true; }, () => { observedTerminal = true; });
    await poll(async () => (await driver.ownerProbeState()).held);
    const active = await driver.ownerInvocationState();
    assert.equal(active.active.length, 1); assert.equal(active.active[0]?.aborted, false);
    const invocation = active.active[0]; assert.ok(invocation !== undefined);
    await driver.assertAuthorCannotCancel(invocation.invocationId, initial.head.generationId);
    assert.equal((await driver.ownerInvocationState()).active[0]?.aborted, false);
    controller.abort();
    await poll(async () => (await driver.ownerInvocationState()).active.some(entry => entry.aborted));
    assert.equal(observedTerminal, false, "Cancellation request must not settle the observer before the actual invocation exits");
    await driver.ownerProbeRelease();
    assert.equal((await running).status, "refused");
    await poll(async () => (await driver.ownerInvocationState()).active.length === 0);
    assert.deepEqual(await driver.ownerProbeState(), { held: false, guestCalls: 1 }, "Abort must prevent the next native guest");
    assert.equal((await readdir(join(cleanupJournalRoot, "settled"))).length, 1);
  } finally {
    controller?.abort();
    try { await driver.ownerProbeRelease(); if (running !== undefined) await running; }
    finally { cleanup = await driver.close(); }
  }
  assert.ok(cleanup !== undefined); assert.equal(cleanup.cleanup.complete, true); assert.equal(cleanup.cleanup.settled, true); assert.deepEqual(cleanup.cleanup.debts, []);
  assert.deepEqual(await readdir(scratchRoot), []); assert.deepEqual(await readdir(stagingRoot), []);
  assert.deepEqual(await readdir(join(cleanupJournalRoot, "pending")), []);
  const observed = { profile: "TEST/title-owner-cancellation-bridge", preaborted: "zero-native-launch", active: "child-abort-observed-between-native-guests",
    observer: "pending-until-actual-terminal", authorCancel: "refused-without-affecting-active-invocation", guestCalls: 1, controllers: "removed", cleanup };
  await writeFile(join(directory, "cancellation-report.json"), JSON.stringify(observed, null, 2), { flag: "wx" });
  return observed;
}

/** D1/D9 only: installed typed controls, using real harmless TEST files and actual Docker image admission. */
export async function qualifyTitleAuthoringBoundaryControls(host: string, directory: string, input: {
  readonly initial: TitleAuthoringSnapshotRaceInputs["initial"]; readonly publication: TitleAuthoringSnapshotRaceInputs["publication"];
  readonly tools: TitleAuthoringSnapshotRaceInputs["tools"]; readonly imageId: `sha256:${string}`;
  readonly dockerPath: string; readonly dockerUseSudo: boolean;
}) {
  const authorRoot = join(directory, "author"); const foreign = join(directory, "foreign-test-author");
  const scratchRoot = join(directory, "native"); const stagingRoot = join(directory, "staging"); const cleanupJournalRoot = join(directory, "journal");
  for (const path of [authorRoot, foreign, scratchRoot, stagingRoot, cleanupJournalRoot]) await mkdir(path, { recursive: true });
  for (const path of [authorRoot, foreign]) {
    await writeFile(join(path, "rule.wat"), input.publication.captured.source, { flag: "wx" });
    await writeFile(join(path, "declarations.json"), input.publication.captured.metadata, { flag: "wx" });
  }
  await mkdir(join(authorRoot, "nested"));
  await writeFile(join(authorRoot, "nested/rule.wat"), input.publication.captured.source, { flag: "wx" });
  await writeFile(join(authorRoot, "nested/declarations.json"), input.publication.captured.metadata, { flag: "wx" });
  await link(join(foreign, "rule.wat"), join(authorRoot, "hard-rule.wat"));
  await symlink(join(foreign, "rule.wat"), join(authorRoot, "foreign-rule.wat"));
  await symlink(join(foreign, "declarations.json"), join(authorRoot, "foreign-metadata.json"));
  const config: TitleAuthoringSnapshotRaceInputs = { ...input, authorRoot, scratchRoot, stagingRoot, cleanupJournalRoot, reportPath: join(directory, "boundary-report.json") };
  const configPath = join(directory, "boundary-inputs.json"); await writeFile(configPath, JSON.stringify(config), { flag: "wx", mode: 0o600 });
  await writeFile(join(host, "qualification/title-boundary-entry.ts"), `import {readFile,writeFile} from "node:fs/promises";
import {observeTitleAuthoringBoundaryControls,createTitleAuthoringRuntime} from "./title-authoring-driver.js";
import type {TitleAuthoringSnapshotRaceInputs} from "../src/title-authoring-contract.js";
const input=JSON.parse(await readFile(${JSON.stringify(configPath)},"utf8")) as TitleAuthoringSnapshotRaceInputs;
const runtime=await createTitleAuthoringRuntime(input);
const initial=input.initial.map(({signatureBytes,...facts})=>({...facts,signatureBundle:Uint8Array.from(signatureBytes)}));
const observed=await observeTitleAuthoringBoundaryControls({initial,tools:input.tools,stagingRoot:input.stagingRoot,authorRoot:input.authorRoot,runtime,
snapshotRevision:()=>input.publication.captured.snapshotRevision,publishSource:async captured=>{if(captured.source!==input.publication.captured.source||captured.metadata!==input.publication.captured.metadata)throw new Error("capture mismatch");return input.publication.artifacts.map(({signatureBytes,...facts})=>({...facts,signatureBundle:Uint8Array.from(signatureBytes)}));}},
{localSource:"rule.wat",localMetadata:"declarations.json",foreignSource:${JSON.stringify(join(foreign, "rule.wat"))},foreignMetadata:${JSON.stringify(join(foreign, "declarations.json"))},sourceLink:"foreign-rule.wat",metadataLink:"foreign-metadata.json"});
await writeFile(input.reportPath,JSON.stringify(observed),{flag:"wx"});console.log(JSON.stringify(observed));
`, { flag: "wx" });
  await writeFile(join(host, "qualification/title-boundary.tsconfig.json"), JSON.stringify({ extends: "./title-authoring.tsconfig.json",
    files: ["title-boundary-entry.ts", "run-title-adapter.ts"] }), { flag: "wx" });
  const checked = await runFile(execPath, [join(host, "node_modules/typescript/bin/tsc"), "--project", "qualification/title-boundary.tsconfig.json", "--listFiles", "--pretty", "false"],
    { cwd: host, timeout: 60_000, maxBuffer: 4 * 1024 * 1024 });
  const compilerInputs = checked.stdout.trim().split(/\r?\n/u); assert.ok(compilerInputs.every(path => path.startsWith(host + "/")));
  const executed = await runFile(execPath, ["title-authoring-output/qualification/title-boundary-entry.js"], { cwd: host, timeout: 600_000, maxBuffer: 131072 });
  assert.equal(executed.stderr, ""); const observed: unknown = JSON.parse(executed.stdout);
  assert.deepEqual(await readdir(scratchRoot), []); assert.deepEqual(await readdir(stagingRoot), []);
  assert.deepEqual(await readdir(join(cleanupJournalRoot, "pending")), []); assert.ok(observed !== null && typeof observed === "object" && "roles" in observed && observed.roles !== null && typeof observed.roles === "object" &&
    "parentNativeOperations" in observed.roles && Array.isArray(observed.roles.parentNativeOperations) && observed.roles.parentNativeOperations.length > 0 &&
    observed.roles.parentNativeOperations.every(id => typeof id === "string" && /^[a-f0-9-]{36}$/u.test(id)));
  assert.ok("preparationInvalidation" in observed && observed.preparationInvalidation !== null && typeof observed.preparationInvalidation === "object" &&
    "nativeOperations" in observed.preparationInvalidation && Array.isArray(observed.preparationInvalidation.nativeOperations) &&
    observed.preparationInvalidation.nativeOperations.length > 0 && observed.preparationInvalidation.nativeOperations.every(id => typeof id === "string" && /^[a-f0-9-]{36}$/u.test(id)));
  const operations = [...observed.roles.parentNativeOperations, ...observed.preparationInvalidation.nativeOperations];
  assert.equal(new Set(operations).size, operations.length);
  assert.deepEqual((await readdir(join(cleanupJournalRoot, "settled"))).sort(),
    operations.map(id => id + ".json").sort(), "Exactly the observed legitimate parent and retained-A operations settled; denied requests add none");
  return { observed, compilerInputs, reportDigest: sha256(await readFile(config.reportPath)) };
}
