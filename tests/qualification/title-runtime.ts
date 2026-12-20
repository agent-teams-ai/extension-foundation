import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createServer, get } from "node:http";
import { mkdir, mkdtemp, readFile, readdir, writeFile, rm, open, lstat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, isAbsolute, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { memoryObserverScript, readLocalMemoryObservation, requireLocalMemoryOutcome, type ContainerOomEvent } from "./artifact/title-runtime-memory-evidence.ts";
import { runFile, sha256 } from "./artifact/native-tools.ts";
import { compileTitleRule, executeTitleRule, reconcileTitleCleanup, TitleRuntimeError,
  type TitleCleanupObligation, type TitleTestRuntime } from "../fixtures/packaged-artifact/title-test-runtime-adapter.ts";
import { titleRuntimeProfile } from "../../fixtures/extism-title-profile/profile.ts";
import { reviewTitleWat, headingTitleWat, thirdTitleWat } from "../fixtures/packaged-artifact/title-rule-wasm-source.ts";

// One finite Linux TEST campaign. Docker, GNU timeout and node-or-bun retain
// compilation/execution/termination ownership; this file is not a supervisor.
assert.equal(process.platform, "linux");
assert.equal(process.arch, "x64");
const repository = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const harnessSources = await Promise.all(["tests/qualification/title-runtime.ts", "tests/qualification/artifact/title-runtime-memory-evidence.ts"]
  .map(async path => ({path, digest: sha256(await readFile(join(repository, path)))})));
const requestedRoot = process.env.EF_TITLE_RUNTIME_ROOT;
if (requestedRoot !== undefined) assert.ok(isAbsolute(requestedRoot));
const root = requestedRoot ?? await mkdtemp(join(tmpdir(), "ef-title-runtime-TEST-"));
if (requestedRoot !== undefined) await mkdir(root, {recursive: false});
await mkdir(join(root, "scratch"));
await mkdir(join(root, "journal"));
await mkdir(join(root, "evidence"));
console.log(JSON.stringify({phase: "prepare", root}));
const dockerPath = process.env.EF_TITLE_DOCKER ?? "/usr/bin/docker";
assert.ok(isAbsolute(dockerPath));
const useSudo = process.env.EF_TITLE_DOCKER_USE_SUDO ?? "0";
assert.ok(useSudo === "0" || useSudo === "1");
const docker = (args: readonly string[], timeout = 15000, maxBuffer = 131072) =>
  runFile(useSudo === "1" ? "/usr/bin/sudo" : dockerPath, useSudo === "1" ? ["-n", dockerPath, ...args] : args,
    {cwd: root, timeout, maxBuffer});
const nativeSources = titleRuntimeProfile.nativeSources;
const sources = await Promise.all(nativeSources.map(async path => { const bytes = await readFile(join(repository, path)); return {path, bytes, digest: sha256(bytes)}; }));
const bindings = sources.map(({path, digest}) => ({path, digest}));
const sourceDigest = sha256(JSON.stringify(bindings));
const contextRoot = join(root, "context");
for (const {path, bytes} of sources) {
  await mkdir(dirname(join(contextRoot, path)), {recursive: true});
  await writeFile(join(contextRoot, path), bytes, {flag: "wx"});
}
const suppliedImage = process.env.EF_TITLE_RUNTIME_IMAGE;
let imageId: string;
if (suppliedImage === undefined) {
  const tag = `ef-title-runtime-test-${randomUUID()}:native`;
  await writeFile(join(root, "evidence/build-attempt.json"), JSON.stringify({tag, sourceDigest, bindings}, null, 2));
  const built = await docker(["build", "--network", "host", "--progress", "plain", "--label",
    `${titleRuntimeProfile.imageSourceLabel}=${sourceDigest}`, "-t", tag, "-f", join(contextRoot, "fixtures/extism-title-profile/Dockerfile"), contextRoot], 900000, 1048576)
    .catch(async (error: unknown) => {
      if (error !== null && typeof error === "object") for (const key of ["stdout", "stderr"] as const) {
        const text = key in error ? (error as Record<string, unknown>)[key] : undefined;
        if (typeof text === "string") await writeFile(join(root, `evidence/build.${key}`), text);
      }
      await writeFile(join(root, "evidence/build.failed"), "Native setup failed; reconcile this exact attempt before retry.\n"); throw error;
    });
  await writeFile(join(root, "evidence/build.stdout"), built.stdout);
  await writeFile(join(root, "evidence/build.stderr"), built.stderr);
  imageId = (await docker(["image", "inspect", tag, "--format", "{{.Id}}"])).stdout.trim();
} else imageId = suppliedImage;
assert.match(imageId, /^sha256:[a-f0-9]{64}$/u);
const image = JSON.parse((await docker(["image", "inspect", imageId])).stdout) as {Config: {Labels: Record<string, string>}; Os: string; Architecture: string}[];
assert.equal(image.length, 1);
assert.equal(image[0]?.Config.Labels[titleRuntimeProfile.imageSourceLabel], sourceDigest, "Reviewed image must bind these exact native sources");
assert.equal(image[0]?.Os, "linux"); assert.equal(image[0]?.Architecture, "amd64");
await writeFile(join(root, "evidence/image.json"), JSON.stringify(image, null, 2));
const syncDirectory = async (path: string) => { const handle = await open(path, "r"); try { await handle.sync(); } finally { await handle.close(); } };
const journal = {
  recordCleanupObligation: async (o: TitleCleanupObligation) => {
    await assert.rejects(lstat(o.scratchDirectory), (e: unknown) => e !== null && typeof e === "object" && "code" in e && e.code === "ENOENT");
    await writeFile(join(root, "journal", `${o.operationId}.json`), JSON.stringify(o), {flag: "wx", mode: 0o600, flush: true});
    await syncDirectory(join(root, "journal"));
  },
  settleCleanupObligation: async (o: TitleCleanupObligation) => {
    await assert.rejects(lstat(o.scratchDirectory), (e: unknown) => e !== null && typeof e === "object" && "code" in e && e.code === "ENOENT");
    await rm(join(root, "journal", `${o.operationId}.json`), {force: true}); await syncDirectory(join(root, "journal"));
  },
};
const context: TitleTestRuntime = {...journal, scratchRoot: join(root, "scratch"), imageId: imageId as `sha256:${string}`, dockerPath,
  runFile: async (command, args, options) => { assert.equal(command, dockerPath); return docker(args, options.timeout, options.maxBuffer); }};
const starter = await readFile(join(repository, "tests/fixtures/packaged-artifact/title-author-starter.wat"), "utf8");
const roles = {review: reviewTitleWat, heading: headingTitleWat, third: thirdTitleWat, starter};
const modules = {review: await compileTitleRule(context, roles.review), heading: await compileTitleRule(context, roles.heading),
  third: await compileTitleRule(context, roles.third), starter: await compileTitleRule(context, roles.starter)};
for (const [title, result] of [["[BUG] (UI) Empty title", "fits"], ["[BUG] Empty title", "remark"], ["Empty title", "fits"]] as const) {
  assert.deepEqual(await executeTitleRule(context, modules.third, title), {status: "returned", result});
  assert.deepEqual(await executeTitleRule(context, modules.starter, title), {status: "returned", result: "fits"});
}
assert.deepEqual(await executeTitleRule(context, modules.review, ""), {status: "returned", result: "remark"});
assert.deepEqual(await executeTitleRule(context, modules.heading, "[BUG] Empty title"), {status: "returned", result: "remark"});
assert.deepEqual(await executeTitleRule(context, modules.heading, "Empty title"), {status: "returned", result: "fits"});
assert.deepEqual(await executeTitleRule(context, modules.third, "a".repeat(256)), {status: "returned", result: "fits"});
await assert.rejects(executeTitleRule(context, modules.third, "a".repeat(257)), (e: unknown) => e instanceof TitleRuntimeError && e.reason === "input-contract");
await assert.rejects(executeTitleRule(context, {...modules.third, digest: `sha256:${"0".repeat(64)}`}, "Empty title"),
  (e: unknown) => e instanceof TitleRuntimeError && e.reason === "module-digest-mismatch");

type CapturedCase = {readonly name: string; readonly stdout: string; readonly stderr: string; readonly exitCode: number; readonly oomKilled: boolean; readonly oomEvents: readonly ContainerOomEvent[]};
const cases: CapturedCase[] = [];
/** Fixed OS/compiler boundary controls, not an alternative title execution API.
 * The canonical adapter above/below is separately exercised for real compile,
 * execute, cancellation and cleanup debt. These controls need deliberate resource
 * limits/commands that the adapter deliberately cannot accept. One finite native
 * command port and canonical cleanup reconciliation remain shared. */
async function specimen(name: string, inputs: Readonly<Record<string, Uint8Array>>, command: readonly string[], memory = "128m"): Promise<CapturedCase> {
  const id = randomUUID();
  const o: TitleCleanupObligation = {schemaVersion: 1, operationId: id, operation: command.includes("/app/ef-title-compile") ? "compile" : "execute",
    containerName: `ef-title-run-test-${id}`, imageId: context.imageId, scratchDirectory: join(context.scratchRoot, `title-${id}`)};
  await journal.recordCleanupObligation(o);
  try {
    await mkdir(o.scratchDirectory, {mode: 0o700});
    await writeFile(join(o.scratchDirectory, "owner.json"), JSON.stringify(o), {flag: "wx", mode: 0o600});
    const mounts: string[] = [];
    for (const [file, bytes] of Object.entries(inputs)) {
      assert.ok(["title.wat", "title.wasm", "title.txt"].includes(file));
      await writeFile(join(o.scratchDirectory, file), bytes, {flag: "wx", mode: 0o644});
      mounts.push("--mount", `type=bind,source=${join(o.scratchDirectory, file)},target=/input/${file},readonly`);
    }
    await docker(["create", "--name", o.containerName, "--label", "agent-teams.test=ef-title-run-20261220", "--pull", "never", "--network", "none", "--read-only",
      "--user", "65534:65534", "--cap-drop", "ALL", "--security-opt", "no-new-privileges=true", "--memory", memory, "--memory-swap", memory,
      "--cpus", "1", "--pids-limit", "16", "--ulimit", "cpu=3:3", "--ulimit", "core=0:0", "--ulimit", "nofile=64:64",
      ...(name.startsWith("memory") ? ["--cgroupns", "private"] : []),
      "--tmpfs", "/tmp:rw,noexec,nosuid,size=1048576", ...mounts, imageId, ...command]);
    await docker(["start", o.containerName]);
    const exitCode = Number((await docker(["wait", o.containerName])).stdout.trim());
    const captured = await docker(["logs", o.containerName]);
    const inspected = JSON.parse((await docker(["inspect", o.containerName])).stdout) as {Id: string; State: {Running: boolean; Status: string; ExitCode: number; OOMKilled: boolean; StartedAt: string; FinishedAt: string}; HostConfig: {Memory: number; MemorySwap: number; NanoCpus: number; PidsLimit: number; ReadonlyRootfs: boolean; NetworkMode: string; CgroupnsMode: string}}[];
    const d = inspected[0]; assert.ok(d !== undefined && inspected.length === 1);
    assert.equal(d.State.Running, false); assert.equal(d.State.Status, "exited"); assert.equal(d.State.ExitCode, exitCode);
    assert.equal(d.HostConfig.Memory, (memory === "6m" ? 6 : 128) * 1024 * 1024);
    assert.equal(d.HostConfig.MemorySwap, d.HostConfig.Memory); assert.equal(d.HostConfig.NanoCpus, 1000000000);
    assert.equal(d.HostConfig.PidsLimit, 16); assert.equal(d.HostConfig.ReadonlyRootfs, true); assert.equal(d.HostConfig.NetworkMode, "none");
    let oomEvents: readonly ContainerOomEvent[] = [];
    if (name.startsWith("memory")) {
      assert.equal(d.HostConfig.CgroupnsMode, "private");
      const until = new Date(Date.parse(d.State.FinishedAt) + 1000).toISOString();
      const observed = await docker(["events", "--since", d.State.StartedAt, "--until", until,
        "--filter", `container=${d.Id}`, "--format",
        '{"containerId":"{{.Actor.ID}}","type":"{{.Type}}","action":"{{.Action}}","timeNano":"{{.TimeNano}}","exitCode":"{{index .Actor.Attributes "exitCode"}}"}']);
      assert.equal(observed.stderr, "");
      oomEvents = observed.stdout.trim() === "" ? [] : observed.stdout.trim().split(/\r?\n/u).map(line => JSON.parse(line) as ContainerOomEvent);
    }
    await writeFile(join(root, "evidence", `${name}.json`), JSON.stringify({obligation: o, captured, inspected, oomEvents}, null, 2));
    const result = {name, ...captured, exitCode, oomKilled: d.State.OOMKilled, oomEvents}; cases.push(result); return result;
  } finally { await reconcileTitleCleanup(context, o); }
}
const timeout = ["timeout", "--signal=KILL", "5"];
const normalInput = {"title.wasm": modules.third.bytes, "title.txt": Buffer.from("Empty title")};
const fuel = await specimen("fuel", normalInput, [...timeout, "/app/ef-title-worker", "scarce"]);
assert.equal(fuel.exitCode, 0); assert.equal(JSON.parse(fuel.stdout).outcome.reason, "fuel-exhausted");
assert.equal((await specimen("compile-deadline", {"title.wat": Buffer.from(starter)}, ["timeout", "--signal=KILL", "0.000001", "/app/ef-title-compile"])).exitCode, 137);
assert.equal((await specimen("runtime-deadline", normalInput, ["timeout", "--signal=KILL", "0.000001", "/app/ef-title-worker"])).exitCode, 137);
const large = await specimen("compile-large", {"title.wat": Buffer.from(" ".repeat(4097))}, [...timeout, "/app/ef-title-compile"]);
assert.deepEqual(JSON.parse(large.stdout), {status: "refused", phase: "compile", reason: "source-too-large"});
const unsupported = await specimen("unsupported-include", {"title.wat": Buffer.from('(module (include "host-only.txt"))')}, [...timeout, "/app/ef-title-compile"]);
assert.deepEqual(JSON.parse(unsupported.stdout), {status: "refused", phase: "compile", reason: "compile-refused"});
const unprovided = await compileTitleRule(context, thirdTitleWat.replaceAll("extism:host/env", "probe:ungranted"));
assert.deepEqual(await executeTitleRule(context, unprovided, "Empty title"), {status: "refused", phase: "preflight", reason: "unsupported-abi"});
// Actual author compiler plus admitted worker exercise both sides of the
// shared signature/combined-local bound; the extra function is never invoked.
for (const [parameters, locals, admitted] of [[64, 0, true], [65, 0, false], [64, 1, false]] as const) {
  const extra = `(func (param ${"i32 ".repeat(parameters)}) (local ${"i32 ".repeat(locals)}))`;
  const source = starter.trimEnd().slice(0, -1) + extra + ")";
  const compiled = await compileTitleRule(context, source);
  assert.deepEqual(await executeTitleRule(context, compiled, "Empty title"), admitted
    ? {status: "returned", result: "fits"}
    : {status: "refused", phase: "preflight", reason: "unsupported-abi"});
}
const malformed = await specimen("module-large", {...normalInput, "title.wasm": Buffer.alloc(65537)}, [...timeout, "/app/ef-title-worker"]);
assert.equal(JSON.parse(malformed.stdout).outcome.reason, "module-too-large");
const wrongOutputSource = starter.replace("(call $alloc (i64.const 8))", "(call $alloc (i64.const 16))")
  .replace("(call $output (local.get $out) (i64.const 8))", "(call $output (local.get $out) (i64.const 16))");
assert.notEqual(wrongOutputSource, starter);
assert.deepEqual(await executeTitleRule(context, await compileTitleRule(context, wrongOutputSource), "Empty title"), {status: "refused", phase: "output", reason: "output-contract"});
const allocation = 'printf -v payload "%16777216s" " "; test "${#payload}" = 16777216 && printf "ALLOCATED_16MIB\\n"';
const memoryCommand = (child: string) => [...timeout, "bash", "-c", memoryObserverScript, "memory-observer", child];
const memoryPositive = await specimen("memory-positive", {}, memoryCommand(allocation));
requireLocalMemoryOutcome(readLocalMemoryObservation(memoryPositive.stdout), 128 * 1024 * 1024, memoryPositive.exitCode, "allocated");
const exhausted = await specimen("memory", {}, memoryCommand(allocation), "6m");
requireLocalMemoryOutcome(readLocalMemoryObservation(exhausted.stdout), 6 * 1024 * 1024, exhausted.exitCode, "oom");
// Actual signal-only negative control: exit137 must not be classified as OOM.
const signalled = await specimen("memory-signal-control", {}, memoryCommand('kill -KILL "$$"'));
assert.equal(signalled.exitCode, 137);
const signalObservation = readLocalMemoryObservation(signalled.stdout);
assert.equal(signalObservation.childExit, 137);
for (const key of ["max", "oom", "oom_kill"]) assert.equal(signalObservation.after[key], "0");
assert.throws(() => requireLocalMemoryOutcome(signalObservation, 128 * 1024 * 1024, signalled.exitCode, "oom"));
assert.deepEqual(await executeTitleRule(context, modules.third, "Empty title"), {status: "returned", result: "fits"});

// D2: exact synthetic Host-only file/env, real local HTTP positive, then zero
// requests from the compiler container. No real secret/document or remote URL.
const requests: string[] = [];
const canary = createServer({requestTimeout: 2000, headersTimeout: 2000}, (request, response) => { requests.push(request.url ?? ""); response.end("TEST"); });
await new Promise<void>((done, reject) => { canary.once("error", reject); canary.listen(0, "127.0.0.1", done); });
try {
  const address = canary.address(); assert.ok(address !== null && typeof address === "object");
  await new Promise<void>((done, reject) => { const request = get({host: "127.0.0.1", port: address.port, path: "/positive", timeout: 2000}, response => { response.resume(); response.once("end", done); }); request.once("error", reject); request.once("timeout", () => request.destroy(new Error("canary positive timed out"))); });
  const secret = join(root, "host-only.txt"); await writeFile(secret, "SYNTHETIC_HOST_ONLY\n", {mode: 0o600});
  const oldMarker = process.env.EF_TITLE_HOST_ONLY_CANARY; process.env.EF_TITLE_HOST_ONLY_CANARY = "SYNTHETIC_ENV_ONLY";
  try {
    const boundary = await specimen("compiler-boundaries", {"title.wat": Buffer.from(starter)}, [...timeout, "bash", "-c",
      '/bin/cat /input/title.wat >/dev/null || exit 20; if /bin/cat "$1" >/dev/null 2>/tmp/read-denied; then exit 21; fi; grep -q "No such file or directory" /tmp/read-denied || exit 22; test "${EF_TITLE_HOST_ONLY_CANARY+x}" != x || exit 23; if exec 3<>"/dev/tcp/127.0.0.1/$2" 2>/tmp/network-denied; then printf "GET /compiler HTTP/1.1\\r\\nHost: test\\r\\n\\r\\n" >&3; exit 24; fi; printf "FILE_DENIED\\nENV_ABSENT\\nNETWORK_DENIED\\n" >&2; /app/ef-title-compile', 'compiler-boundary', secret, String(address.port)]);
    assert.equal(boundary.exitCode, 0); assert.equal(JSON.parse(boundary.stdout).status, "compiled");
    assert.ok(boundary.stderr.includes("FILE_DENIED\nENV_ABSENT\nNETWORK_DENIED\n")); assert.deepEqual(requests, ["/positive"]);
  } finally { if (oldMarker === undefined) delete process.env.EF_TITLE_HOST_ONLY_CANARY; else process.env.EF_TITLE_HOST_ONLY_CANARY = oldMarker; }
} finally { await new Promise<void>((done, reject) => canary.close(error => error === undefined ? done() : reject(error))); }

// Actual physical cancellation; then an injected cleanup refusal with a live
// owned container, caller journal retention and fresh-context recovery/no rerun.
const abort = new AbortController(); let creates = 0; let starts = 0; let injectFailure = false; let cancelledExit: number | undefined;
const faultContext: TitleTestRuntime = {...context, runFile: async (command, original, options) => {
  let args = original;
  if (args[0] === "create") { creates++; if (injectFailure) { const entry = args.indexOf("/app/ef-title-worker"); assert.ok(entry > 0); args = [...args.slice(0, entry), "bash", "-c", "sleep 2; exec /app/ef-title-worker"]; } }
  if (args[0] === "start") starts++;
  if (args[0] === "kill" && injectFailure) throw new Error("TEST injected cleanup refusal");
  const running = context.runFile(command, args, options);
  if (args[0] === "wait" && !abort.signal.aborted) queueMicrotask(() => abort.abort());
  const result = await running;
  if (args[0] === "inspect" && args.includes("--format")) { const state = JSON.parse(result.stdout) as {Running: boolean; ExitCode: number}; if (!state.Running) cancelledExit = state.ExitCode; }
  return result;
}};
await assert.rejects(executeTitleRule(faultContext, modules.third, "Empty title", abort.signal), (e: unknown) => e instanceof TitleRuntimeError && e.reason === "cancelled");
assert.equal(cancelledExit, 137);
assert.deepEqual(await executeTitleRule(context, modules.third, "Empty title"), {status: "returned", result: "fits"});
const debtAbort = new AbortController(); injectFailure = true;
const debtContext: TitleTestRuntime = {...faultContext, runFile: async (command, args, options) => {
  if (args[0] === "wait" && !debtAbort.signal.aborted) queueMicrotask(() => debtAbort.abort());
  return faultContext.runFile(command, args, options);
}};
let obligation: TitleCleanupObligation | undefined;
try { await executeTitleRule(debtContext, modules.third, "Empty title", debtAbort.signal); assert.fail("cleanup must retain debt"); }
catch (e: unknown) { assert.ok(e instanceof TitleRuntimeError && e.reason === "cleanup-unknown" && e.cleanupObligation !== undefined); obligation = e.cleanupObligation; }
assert.ok(obligation !== undefined);
const live = JSON.parse((await docker(["inspect", "--format", "{{json .State}}", obligation.containerName])).stdout) as {Running: boolean}; assert.equal(live.Running, true);
const retained: unknown = JSON.parse(await readFile(join(root, "journal", `${obligation.operationId}.json`), "utf8")); assert.deepEqual(retained, obligation);
const beforeRecovery = {creates, starts};
let recoveryExit: number | undefined;
await reconcileTitleCleanup({...context, runFile: async (command, args, options) => {
  assert.ok(!["create", "start", "run"].includes(args[0] ?? ""));
  const result = await context.runFile(command, args, options);
  if (args[0] === "inspect" && args.includes("--format")) { const state = JSON.parse(result.stdout) as {Running: boolean; ExitCode: number}; if (!state.Running) recoveryExit = state.ExitCode; }
  return result;
}}, retained as TitleCleanupObligation);
assert.equal(recoveryExit, 137);
assert.deepEqual({creates, starts}, beforeRecovery);
assert.deepEqual(await readdir(join(root, "journal")), []);
assert.deepEqual(await executeTitleRule(context, modules.third, "Empty title"), {status: "returned", result: "fits"});
assert.deepEqual(await readdir(join(root, "scratch")), []); assert.deepEqual(await readdir(join(root, "journal")), []);
const receipt = {schemaVersion: 1, status: "passed", profile: titleRuntimeProfile.id, target: titleRuntimeProfile.target, imageId, sourceDigest, bindings, harnessSources, dockerPath, dockerUseSudo: useSudo === "1",
  node: process.version, adapterDigest: sha256(await readFile(join(repository, "tests/fixtures/packaged-artifact/title-test-runtime-adapter.ts"))),
  guestSources: Object.fromEntries(Object.entries(roles).map(([name, source]) => [name, sha256(source)])),
  modules: Object.fromEntries(Object.entries(modules).map(([name, module]) => [name, {digest: module.digest, bytes: module.bytes.length, compileUs: module.compileUs}])),
  cases, compilerCanaryRequests: 0, physicalCancellationExit: cancelledExit, retainedCleanupObligation: obligation, recoveryBusinessRetry: false, recoveryExit, liveResourceAtCleanupFault: live, beforeRecovery, allOwnedResourcesClosed: true};
await writeFile(join(root, "receipt.json"), JSON.stringify(receipt, null, 2));
console.log(JSON.stringify({status: "passed", root, imageId, sourceDigest, receipt: join(root, "receipt.json")}));
