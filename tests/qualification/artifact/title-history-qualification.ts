import assert from "node:assert/strict";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { isAbsolute, join } from "node:path";
import { execPath, env } from "node:process";
import type { Pnpm } from "./author-project.ts";
import type { ProjectKit } from "./project-packet.ts";
import type { IsolatedTitleInputs } from "../../fixtures/packaged-artifact/title-chain-inputs.ts";
import { installTitleProjectSql } from "./title-kit-postgres.ts";
import { installTitleAuthoringDriver } from "./title-authoring-qualification.ts";
import { withPostgres } from "./project-postgres.ts";
import { runFile, sha256 } from "./native-tools.ts";

const object = (value: unknown): Record<string, unknown> => {
  assert.ok(value !== null && typeof value === "object" && !Array.isArray(value)); return value as Record<string, unknown>;
};

/** Separate installed Title0.5 cohort and fresh schema2 domain. Default0.4 evidence stays independent. */
export async function qualifyTitleRecentHistory(input: {
  readonly repository: string; readonly temporary: string; readonly pnpm: Pnpm; readonly project: ProjectKit;
  readonly bin: string; readonly title: IsolatedTitleInputs;
  readonly reviewedAdapter: { readonly path: string; readonly digest: `sha256:${string}` };
}) {
  const host = join(input.temporary, "title-history-host");
  const root = join(input.temporary, "title-history-state");
  const database = join(input.temporary, "title-history-database");
  await mkdir(root, { mode: 0o700 }); await mkdir(database);
  for (const name of ["native-scratch", "native-journal", "verification"]) await mkdir(join(root, name));
  const install = await installTitleProjectSql(input.repository, host, input.pnpm, input.project);
  const adapter = await readFile(input.reviewedAdapter.path);
  assert.equal(sha256(adapter), input.reviewedAdapter.digest);
  await writeFile(join(host, "qualification/run-title-adapter.ts"), adapter, { flag: "wx" });
  const driver = await installTitleAuthoringDriver(input.repository, host);
  for (const file of ["personal-title-policy.ts", "title-history.ts", "title-recovery.ts", "title-installation-removal.ts", "title-installation-removal-controls.ts", "project-cleanup-controls.ts"]) {
    const source = await readFile(join(input.repository, "fixtures/composed-review-consumer/qualification", file), "utf8");
    await writeFile(join(host, "qualification", file), source
      .replaceAll('"../../../tests/fixtures/packaged-artifact/title-test-runtime-adapter.js"', '"./run-title-adapter.js"')
      .replaceAll('"../../../tests/fixtures/packaged-artifact/title-chain-inputs.js"', '"../src/title-chain-inputs.js"')
      .replaceAll('"../chain-', '"../src/chain-').replaceAll('"../project-', '"../src/project-'), { flag: "wx" });
  }
  await writeFile(join(host, "qualification/title-history.tsconfig.json"), JSON.stringify({
    compilerOptions: { target: "ES2024", module: "NodeNext", moduleResolution: "NodeNext", lib: ["ES2024"], types: ["node"],
      strict: true, noUncheckedIndexedAccess: true, exactOptionalPropertyTypes: true, skipLibCheck: false,
      noEmitOnError: true, rootDir: "..", outDir: "../title-history-output", declaration: true }, files: ["title-history.ts"],
  }), { flag: "wx" });
  const compiler = join(host, "node_modules/typescript/bin/tsc");
  const checked = await runFile(execPath, [compiler, "--project", "qualification/title-history.tsconfig.json", "--listFiles", "--pretty", "false"],
    { cwd: host, timeout: 60_000, maxBuffer: 4 * 1024 * 1024 }).catch(async (cause: unknown) => {
      const artifacts = env.EF_QUALIFICATION_ARTIFACT_DIR;
      if (artifacts !== undefined && isAbsolute(artifacts)) {
        await mkdir(artifacts, { recursive: true });
        const failure = cause !== null && typeof cause === "object" ? cause : {};
        const output = (key: string) => { const text: unknown = Reflect.get(failure, key);
          return typeof text === "string" ? text.slice(0, 65536).replaceAll(host, "<installed-title-history>") : ""; };
        await writeFile(join(artifacts, "title-history-typecheck-failure.json"), JSON.stringify({
          stdout: output("stdout"), stderr: output("stderr"), worker: sha256(await readFile(join(host, "qualification/title-history.ts"))),
        }), { mode: 0o600 });
      }
      throw cause;
    });
  const compilerInputs = checked.stdout.trim().split(/\r?\n/u);
  assert.ok(compilerInputs.every(path => path.startsWith(host + "/")), "Title history must compile against its own installed cohort");
  const borrowed = await readFile(input.title.borrowedDataPath);
  for (const name of ["title-history", "title-byte-probe", "title-byte-check", "title-recovery"])
    await writeFile(join(root, name + ".lock"), "", { flag: "wx", mode: 0o600 });
  return withPostgres(input.bin, database, async socket => {
    const title = { ...input.title, scratchRoot: join(root, "native-scratch"), cleanupJournalRoot: join(root, "native-journal"), stagingRoot: join(root, "verification") };
    const inputsPath = join(root, "inputs.json");
    const bytes = JSON.stringify({ title, socket, bin: input.bin, root });
    await writeFile(inputsPath, bytes, { flag: "wx", mode: 0o600 });
    const run = async (phase: "seed" | "restart" | "byte-calibrate" | "byte-seed" | "byte-restart" |
      "recovery-seed" | "recovery-restart" | "recovery-fresh" | "recovery-corrupt" | "recovery-incompatible", path = inputsPath): Promise<Record<string, unknown>> => {
      const lock = phase.startsWith("recovery-") ? "title-recovery" : phase === "byte-calibrate" ? "title-byte-probe" : phase.startsWith("byte-") ? "title-byte-check" : "title-history";
      const command = () => runFile("flock", ["--no-fork", "--nonblock", "--conflict-exit-code=73", join(root, lock + ".lock"),
        execPath, "title-history-output/qualification/title-history.js", path, phase], { cwd: host, timeout: 600_000, maxBuffer: 1024 * 1024 });
      const retainFailure = async (cause: unknown, privateOnly = false) => {
        const destination = privateOnly ? root : env.EF_QUALIFICATION_ARTIFACT_DIR;
        if (destination === undefined || !isAbsolute(destination)) return;
        await mkdir(destination, { recursive: true, mode: 0o700 });
        const failure = cause !== null && typeof cause === "object" ? cause : {};
        const output = (key: string) => { const text: unknown = Reflect.get(failure, key);
          return typeof text === "string" ? text.slice(0, 65536).replaceAll(host, "<installed-title-history>") : ""; };
        const code: unknown = Reflect.get(failure, "code"), signal: unknown = Reflect.get(failure, "signal");
        await writeFile(join(destination, "title-history-native-failure-" + phase + ".json"), JSON.stringify({ phase,
          worker: sha256(await readFile(join(host, "qualification/title-history.ts"))),
          code: typeof code === "number" || typeof code === "string" ? code : null,
          signal: typeof signal === "string" ? signal : null, stdout: output("stdout"), stderr: output("stderr") }), { mode: 0o600 });
      };
      if (phase === "recovery-seed" || phase === "recovery-corrupt" || phase === "recovery-incompatible") {
        const interrupted = command().then(async result => {
          await retainFailure({ ...result, code: 0, signal: null }, true); return result;
        }, async (cause: unknown) => {
          if (!(cause instanceof Error && "signal" in cause && cause.signal === "SIGKILL")) await retainFailure(cause, true);
          throw cause;
        });
        await assert.rejects(interrupted, (cause: unknown) => cause instanceof Error && "signal" in cause && cause.signal === "SIGKILL");
        const value = object(JSON.parse(await readFile(join(root, phase + "-process-loss.json"), "utf8")));
        assert.equal(value.phase, phase); assert.equal(value.processLossRequired, true);
        assert.equal(value.cleanupComplete, phase === "recovery-seed");
        if (phase !== "recovery-seed") assert.equal(value.closeError, "The PostgreSQL store still owns domain sessions");
        else { assert.equal(value.physicalDeletion, "pending"); assert.equal(value.interruptedAfter, "durable-disable-before-physical-removal"); }
        assert.ok(typeof value.pid === "number" && Number.isSafeInteger(value.pid));
        assert.throws(() => process.kill(value.pid as number, 0), { code: "ESRCH" });
        await runFile("flock", ["--no-fork", "--nonblock", "--conflict-exit-code=73", join(root, lock + ".lock"), execPath, "--eval", ""],
          { cwd: host, timeout: 10_000 });
        return { ...value, physicalProcessLossConfirmed: true, flockReleased: true };
      }
      const result = await command().catch(async (cause: unknown) => { await retainFailure(cause); throw cause; });
      assert.equal(result.stderr, "");
      const value = object(JSON.parse(result.stdout)); assert.equal(value.phase, phase);
      if (phase !== "byte-calibrate" && !phase.startsWith("recovery-")) assert.equal(value.repeatedEffects, 0);
      assert.equal(value.cleanupComplete, true); return value;
    };
    const seed = await run("seed");
    // Independent canonical read only; never remove or edit an original to simulate pruning.
    const canonical = async (domain: "TEST/title-recent-history" | "TEST/title-byte-probe" | "TEST/title-byte-check" |
      "TEST/title-recovery-old" | "TEST/title-recovery-new" | "TEST/title-recovery-corrupt" | "TEST/title-recovery-incompatible") => {
      const readback = await runFile(join(input.bin, "psql"), ["--no-psqlrc", "--no-password", "--quiet", "--tuples-only", "--no-align",
      "--host", socket, "--username", "ef_owner", "--dbname", "postgres", "--set", "ON_ERROR_STOP=1", "--command",
      "SELECT document::text FROM lmu_authority_domains_v1 WHERE domain_id='" + domain + "'"], { timeout: 30_000 });
      return object(JSON.parse(readback.stdout));
    };
    const document = await canonical("TEST/title-recent-history");
    assert.equal(document.schemaVersion, 2); assert.deepEqual(document.head, seed.head); assert.deepEqual(document.candidate, seed.candidate);
    assert.ok(Array.isArray(document.originals));
    assert.equal(document.originals.length, 3, "Six count-pressure updates must retain the exact recent-history budget");
    const first = object(seed.first);
    assert.ok(document.originals.every(row => object(object(row).request).attemptId !== first.attemptId));
    const restarted = await run("restart");
    assert.notEqual(seed.pid, restarted.pid); assert.deepEqual(restarted.head, seed.head); assert.deepEqual(restarted.candidate, seed.candidate);
    assert.deepEqual(restarted.oldOriginal, { status: "unknown" });
    const probePath = join(root, "title-byte-probe-inputs.json");
    await writeFile(probePath, bytes, { flag: "wx", mode: 0o600 });
    const calibration = await run("byte-calibrate", probePath);
    const probe = await canonical("TEST/title-byte-probe");
    assert.equal(probe.schemaVersion, 2);
    assert.ok(Array.isArray(probe.originals) && probe.originals.length === 2);
    const charges = probe.originals.map(value => object(value).charge);
    const firstCharge = charges[0]; const secondCharge = charges[1];
    assert.ok(typeof firstCharge === "number" && Number.isSafeInteger(firstCharge) && firstCharge > 0);
    assert.ok(typeof secondCharge === "number" && Number.isSafeInteger(secondCharge) && secondCharge > 0);
    const byteLimit = firstCharge + secondCharge - 1;
    assert.ok(byteLimit >= Math.max(firstCharge, secondCharge));
    const bytePath = join(root, "title-byte-check-inputs.json");
    await writeFile(bytePath, JSON.stringify({ title, socket, bin: input.bin, root, byteLimit }), { flag: "wx", mode: 0o600 });
    const byteSeed = await run("byte-seed", bytePath);
    assert.equal(byteSeed.staleAttemptObservation, "original-handle-replayed");
    const byteDocument = await canonical("TEST/title-byte-check");
    assert.equal(byteDocument.schemaVersion, 2);
    assert.equal(object(byteDocument.history).maxAttempts, 8, "Count pressure cannot cause this eviction");
    assert.equal(object(byteDocument.history).maxBytes, byteLimit);
    assert.ok(Array.isArray(byteDocument.originals) && byteDocument.originals.length === 1);
    assert.equal(object(byteDocument.originals[0]).charge, secondCharge);
    assert.ok(Array.isArray(byteSeed.observations) && byteSeed.observations.length === 2);
    assert.equal(object(object(byteSeed.observations[0]).history).reservedBytes, firstCharge,
      "Equal-length fresh domains must have the independently observed exact first allocation");
    assert.equal(object(object(byteSeed.observations[1]).history).reservedBytes, secondCharge);
    assert.deepEqual(byteSeed.oldOriginal, { status: "unknown" });
    const byteRestarted = await run("byte-restart", bytePath);
    assert.equal(byteRestarted.staleAttemptObservation, "stale-intent-refused");
    assert.notEqual(byteSeed.pid, byteRestarted.pid);
    assert.deepEqual(byteRestarted.head, byteSeed.head); assert.deepEqual(byteRestarted.candidate, byteSeed.candidate);
    const bytePressure = { calibration, byteLimit, firstCharge, secondCharge, overflowBytes: 1,
      seed: byteSeed, restarted: byteRestarted, countLimit: 8, originalsRetained: byteDocument.originals.length };
    const recoverySeed = await run("recovery-seed");
    const disabledBefore = await canonical("TEST/title-recovery-old");
    assert.equal(disabledBefore.enabled, false);
    // New installation is independent even while the exact old deletion remains pending.
    const recoveryFresh = await run("recovery-fresh");
    const recoveryRestart = await run("recovery-restart");
    assert.notEqual(recoverySeed.pid, recoveryRestart.pid);
    const disabledAfter = await canonical("TEST/title-recovery-old");
    for (const key of ["schemaVersion", "domainId", "incarnation", "intentNamespace", "initial", "history", "candidate", "head", "enabled", "originals"])
      assert.deepEqual(disabledAfter[key], disabledBefore[key], "Cold ownership acquisition must preserve " + key);
    assert.notEqual(recoveryRestart.pid, recoveryFresh.pid);
    assert.notEqual(recoverySeed.installation, recoveryFresh.installation);
    assert.notEqual(recoverySeed.domain, recoveryFresh.domain);
    const storageFaults: unknown[] = [];
    for (const kind of ["corrupt", "incompatible"] as const) {
      const domain = kind === "corrupt" ? "TEST/title-recovery-corrupt" : "TEST/title-recovery-incompatible";
      const before = await canonical(domain);
      assert.equal(before.schemaVersion, 2);
      // Deliberate TEST storage fault, never an emulation of history pruning.
      const update = kind === "corrupt" ? "jsonb_set(document, '{candidate}', 'null'::jsonb)" :
        "jsonb_set(document, '{schemaVersion}', '999'::jsonb)";
      await writeFile(join(root, "recovery-" + kind + "-before.json"), JSON.stringify(before), { flag: "wx", mode: 0o600 });
      await runFile(join(input.bin, "psql"), ["--no-psqlrc", "--no-password", "--quiet", "--host", socket,
        "--username", "ef_owner", "--dbname", "postgres", "--set", "ON_ERROR_STOP=1", "--command",
        "UPDATE lmu_authority_domains_v1 SET document=" + update + " WHERE domain_id='" + domain + "'"], { timeout: 30_000 });
      const injected = await canonical(domain);
      await writeFile(join(root, "recovery-" + kind + "-injected.json"), JSON.stringify(injected), { flag: "wx", mode: 0o600 });
      const observed = await run(kind === "corrupt" ? "recovery-corrupt" : "recovery-incompatible");
      for (const counter of ["preparations", "nativeCalls", "titleReads", "effects"]) assert.equal(observed[counter], 0);
      assert.equal(observed.refused, true); assert.equal(observed.fallbackCreated, false);
      assert.deepEqual(await canonical(domain), injected, "Failed open cannot reset/regrant corrupted state");
      storageFaults.push({ kind, before, injected, observed });
    }
    assert.ok(recoveryRestart.physicalRemoval !== undefined);
    const recovery = { seed: recoverySeed, restarted: recoveryRestart, fresh: recoveryFresh, storageFaults,
      physicalDeletion: "exact old synthetic payload/settings removed after interrupted disable; new installation preserved" };
    assert.deepEqual(await readFile(input.title.borrowedDataPath), borrowed);
    assert.equal(await readFile(inputsPath, "utf8"), bytes);
    assert.deepEqual(await readdir(join(title.cleanupJournalRoot, "pending")), []);
    const receipt = { profile: "title-rule-integration-v1/recent-history", install, driver, compilerInputs, seed, restarted, bytePressure, recovery,
      inputDigest: sha256(bytes), schemaVersion: document.schemaVersion, originalsRetained: document.originals.length,
      workerDigest: sha256(await readFile(join(host, "qualification/title-history.ts"))),
      policyDigest: sha256(await readFile(join(host, "qualification/personal-title-policy.ts"))),
      recoveryDigest: sha256(await readFile(join(host, "qualification/title-recovery.ts"))),
      removalDigest: sha256(await readFile(join(host, "qualification/title-installation-removal.ts"))),
      borrowedPreserved: true, nativeObligationsEmpty: true };
    if (env.EF_QUALIFICATION_ARTIFACT_DIR !== undefined && isAbsolute(env.EF_QUALIFICATION_ARTIFACT_DIR)) {
      await mkdir(env.EF_QUALIFICATION_ARTIFACT_DIR, { recursive: true });
      await writeFile(join(env.EF_QUALIFICATION_ARTIFACT_DIR, "title-recent-history.json"), JSON.stringify(receipt), { mode: 0o600 });
    }
    return receipt;
  });
}
