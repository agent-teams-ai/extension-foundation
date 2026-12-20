import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, open, readFile, readdir, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { createProcessExecutor } from "node-or-bun";
import { createNodeProcessAdapter } from "node-or-bun/node";
import { createTitleChainPorts } from "../chain-wasm-consumer.js";
import { sameProjectCandidate } from "../project-authority.js";
import { readProjectCleanupReport } from "../project-host.js";
import { executeTitleRule, reconcileTitleCleanup, type TitleTestRuntime, type TitleCleanupObligation } from "../../../tests/fixtures/packaged-artifact/title-test-runtime-adapter.js";
import type { TitleRecoveryInput } from "./title-recovery.js";
import { openTitleRecoveryOwner } from "./title-recovery.js";
import { openPostgresAuthorityStore } from "live-module-updates/postgres";

/** Two real processes: original LMU debt remains historical; recovery never replays it. */
export async function observeTitleCleanupRestart(history: TitleRecoveryInput, directory: string, phase: "fault" | "recover" | "cleanup", fd: number) {
  const input = history.title;
  const finite = createProcessExecutor(createNodeProcessAdapter());
  const native = async (args: readonly string[], maxCaptureBytesTotal = 32768) => {
    const result = await finite.run({command: input.dockerUseSudo ? "/usr/bin/sudo" : input.dockerPath,
      args: input.dockerUseSudo ? ["-n", input.dockerPath, ...args] : args,
      cwd: directory, timeoutMs: 15000, maxCaptureBytesTotal, strictUtf8: true});
    assert.equal(result.exitCode, 0); assert.equal(result.signal, null);
    return {stdout: result.stdout, stderr: result.stderr};
  };
  const pending = join(input.cleanupJournalRoot, "pending");
  const settled = join(input.cleanupJournalRoot, "settled");
  await mkdir(pending, {recursive: true}); await mkdir(settled, {recursive: true});
  const recordPath = (root: string, o: TitleCleanupObligation) => {
    assert.match(o.operationId, /^[a-f0-9-]{36}$/u); return join(root, o.operationId + ".json");
  };
  const sync = async (path: string) => { const fd = await open(path, "r"); try { await fd.sync(); } finally { await fd.close(); } };
  let inject = phase === "fault";
  const abort = new AbortController();
  let businessCreates = 0;
  const context: TitleTestRuntime = {scratchRoot: input.scratchRoot, imageId: input.imageId, dockerPath: input.dockerPath,
    recordCleanupObligation: async o => { await writeFile(recordPath(pending, o), JSON.stringify(o), {flag: "wx", mode: 0o600, flush: true}); await sync(pending); },
    settleCleanupObligation: async o => { assert.deepEqual(JSON.parse(await readFile(recordPath(pending, o), "utf8")), o); await rename(recordPath(pending, o), recordPath(settled, o)); await sync(settled); await sync(pending); },
    runFile: async (command, original, options) => {
      assert.equal(command, input.dockerPath); let args = original;
      if (args[0] === "create") {
        businessCreates++;
        if (inject) { const entry = args.indexOf("/app/ef-title-worker"); assert.ok(entry > 0); args = [...args.slice(0, entry), "bash", "-c", "sleep 2; exec /app/ef-title-worker"]; }
      }
      if (args[0] === "kill" && inject) throw new Error("TEST injected native cleanup refusal");
      const result = native(args, options.maxBuffer);
      if (args[0] === "wait" && inject && !abort.signal.aborted) queueMicrotask(() => abort.abort());
      return result;
    },
  };
  const originalPath = join(directory, "original-lmu-debt.json");
  if (phase === "cleanup") {
    inject = false;
    const retained = await readdir(pending);
    for (const file of retained) {
      assert.match(file, /^[a-f0-9-]{36}\.json$/u);
      await reconcileTitleCleanup(context, JSON.parse(await readFile(join(pending, file), "utf8")) as TitleCleanupObligation);
    }
    assert.equal(businessCreates, 0);
    assert.deepEqual(await readdir(pending), []);
    return {phase, pid: process.pid, reconciled: retained.length, businessRetry: false};
  }

  const borrowed = await readFile(input.borrowedDataPath);
  const borrowedDigest = createHash("sha256").update(borrowed).digest("hex");
  const requireCleanIngress = async () => { if ((await readdir(pending)).length !== 0) throw new Error("title-cleanup-pending"); };
  const openOwner = async () => {
    await requireCleanIngress();
    return openTitleRecoveryOwner(history, {domainId: "TEST/r6-restart", installationId: "TEST/r6-installation",
      incarnation: "TEST/r6-durable-owner", lockPath: join(directory,"r6-owner.lock"), fd,
      mode: phase === "fault" ? "create" : "openExisting"});
  };
  let recovery: unknown;
  if (phase === "recover") {
    const original: unknown = JSON.parse(await readFile(originalPath, "utf8"));
    assert.ok(original !== null && typeof original === "object" && "obligation" in original);
    const obligation = original.obligation as TitleCleanupObligation;
    assert.deepEqual(JSON.parse(await readFile(recordPath(pending, obligation), "utf8")), obligation);
    // The same startup admission predicate used by the TEST coordinator refuses work.
    await assert.rejects(openOwner(), /title-cleanup-pending/u);
    const before = businessCreates;
    await reconcileTitleCleanup(context, obligation);
    assert.equal(businessCreates, before, "Recovery must not create/retry native business work");
    assert.deepEqual(await readdir(pending), []);
    recovery = {operationId: obligation.operationId, containerName: obligation.containerName, noBusinessRetry: businessCreates === 0};
    assert.deepEqual(JSON.parse(await readFile(originalPath, "utf8")), original, "Original incomplete LMU report is immutable");
  } else assert.deepEqual(await readdir(pending), []);
  if (phase === "fault") {
    const bootstrap = await openPostgresAuthorityStore({host: history.socket, database: "postgres", user: "ef_owner"});
    try { await bootstrap.install(); } finally { await bootstrap.close(); }
  }
  const owned = await openOwner();
  const {store, owner, selected: selection, basis} = owned;
  try {
  let confirmed = false;
  const savedHead = owner.inspect().head;
  if (phase === "recover") {
    const original = JSON.parse(await readFile(originalPath,"utf8")) as {head:unknown;candidate:unknown;borrowedDigest:string};
    assert.equal(borrowedDigest, original.borrowedDigest);
    assert.deepEqual(owner.inspect().head, original.head);
    assert.deepEqual(owner.inspect().candidate, original.candidate);
  }
  const ports = createTitleChainPorts(description => sameProjectCandidate(description, selection.candidate.description) ? selection : undefined,
    {isCurrent: id => id === basis.basisId && owner.inspect().enabled, mayInvoke: (candidate, signal) => confirmed && !signal.aborted && sameProjectCandidate(candidate, owner.inspect().candidate), executionRevision: () => "TEST/r6-epoch", mayContinue: (_candidate, signal) => confirmed && !signal.aborted && owner.inspect().enabled},
    async (artifact, title, signal) => {
      const bytes = artifact.copyModule();
      const digest = `sha256:${createHash("sha256").update(bytes).digest("hex")}` as const;
      const result = await executeTitleRule(context, {bytes, digest}, title, signal);
      if (result.status !== "returned") throw new Error("title-native-refused"); return result.result;
    }, {cleanupSettled: async value => {
      const o = value as TitleCleanupObligation;
      try { await readFile(recordPath(pending, o)); return false; }
      catch (e) { if (!(e instanceof Error && "code" in e && e.code === "ENOENT")) throw e; }
      assert.deepEqual(JSON.parse(await readFile(recordPath(settled, o), "utf8")), o); return true;
    }});
  const attached = await owner.attach({...ports,limits:{maxAttempts:2,maxCandidates:1,maxRetainedPredecessors:1,maxActiveWork:4}});
  assert.ok(attached.status === "attached"); const runtime = attached.runtime;
  assert.notEqual((await runtime.invoke("Empty title",new AbortController().signal)).status,"returned","Old consent is never revived");
  confirmed = true; // Explicit fresh synthetic confirmation, not persisted consent replay.
  if (phase === "fault") {
    const failed = await runtime.invoke("Empty title", abort.signal);
    assert.notEqual(failed.status, "returned");
    const created = businessCreates;
    assert.notEqual((await runtime.invoke("Empty title", new AbortController().signal)).status, "returned");
    assert.equal(businessCreates, created, "LMU preparation retains debt and denies new native work");
    const report = readProjectCleanupReport(await runtime.close());
    assert.equal(report.complete, false); assert.ok(report.debts.length > 0);
    const files = await readdir(pending); assert.equal(files.length, 1); assert.ok(files[0] !== undefined);
    const obligation = JSON.parse(await readFile(join(pending, files[0]), "utf8")) as TitleCleanupObligation;
    const state = JSON.parse((await native(["inspect", "--format", "{{json .State}}", obligation.containerName])).stdout) as {Running: boolean};
    assert.equal(state.Running, true);
    assert.ok(JSON.stringify(report.raw).includes(obligation.operationId), "LMU original cleanup report must retain the same native identity");
    await writeFile(originalPath, JSON.stringify({pid: process.pid, report: report.raw, obligation, candidate: selection.candidate.description,
      businessCreates, resourceRunningAtDebt: state.Running, head:savedHead, borrowedDigest}, null, 2), {flag: "wx", flush: true});
    const evidence = {pid: process.pid, lmuCleanup: {complete: report.complete, settled: report.settled,
      debts: report.debts.map(value => { assert.ok(value !== null && typeof value === "object"); const debt = value as Record<string, unknown>;
        return {code: debt.code, generationId: debt.generationId, scope: debt.scope,
          ...(debt.cleanupObligation === undefined ? {} : {cleanupObligation: debt.cleanupObligation})}; })},
      obligation, persistentHead: {generationId: savedHead.generationId,
        digest: createHash("sha256").update(JSON.stringify(savedHead)).digest("hex")},
      businessCreates, resourceRunningAtDebt: state.Running};
    await writeFile(join(directory,"original-lmu-debt-evidence.json"),JSON.stringify(evidence,null,2),{flag:"wx",flush:true});
    await sync(directory);
    assert.deepEqual(await readFile(input.borrowedDataPath), borrowed);
    // Deliberate process loss, not graceful draining of the outstanding docker-wait child.
    // Its native container and durable obligation remain for the next actual process.
    console.log(JSON.stringify({phase, pid: process.pid, status: "debt-retained", operationId: obligation.operationId}));
    // Incomplete cleanup deliberately keeps the session active. Process loss
    // releases OS/connection custody; it must not claim a graceful store close.
    // The normal/failure finally below is intentionally bypassed by this exit.
    process.exit(0);
  }
  inject = false;
  const useful = await runtime.invoke("Empty title", new AbortController().signal);
  assert.equal(useful.status, "returned");
  assert.ok(businessCreates > 0, "The fresh current request must perform real native work");
  if (useful.status === "returned") assert.deepEqual(useful.value, []);
  const report = readProjectCleanupReport(await runtime.close());
  assert.equal(report.complete, true); assert.deepEqual(report.debts, []);
  assert.deepEqual(await readdir(pending), []);
  assert.deepEqual(await readFile(input.borrowedDataPath), borrowed);
  const result = {phase, pid: process.pid, status: "recovered", recovery, useful, cleanup: report, nativeCreatesAfterRecovery: businessCreates, borrowedPreserved: true, borrowedDigest};
  await writeFile(join(directory, "recovered.json"), JSON.stringify(result, null, 2), {flag: "wx", flush: true});
  await writeFile(join(directory,"recovered-evidence.json"),JSON.stringify({pid:process.pid,status:"recovered",recovery,
    persistentHead:{generationId:savedHead.generationId,digest:createHash("sha256").update(JSON.stringify(savedHead)).digest("hex")},
    samePersistentHead:true, freshConfirmationRequired:true, usefulStatus:useful.status,
    nativeCreatesAfterRecovery:businessCreates,cleanup:{complete:report.complete,settled:report.settled,debts:report.debts},borrowedPreserved:true,borrowedDigest},null,2),{flag:"wx",flush:true});
  return result;
  } finally { try { await owner.close(); } finally { await store.close(); } }
}
