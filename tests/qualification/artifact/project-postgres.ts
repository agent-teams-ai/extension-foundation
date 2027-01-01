import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { appendFile, copyFile, mkdir, mkdtemp, readFile, readdir, realpath, rm, stat, writeFile } from "node:fs/promises";
import { isAbsolute, join, sep } from "node:path";
import { env, execPath } from "node:process";
import { parse, stringify } from "yaml";
import type { Pnpm } from "./author-project.ts";
import type { ProjectRequests } from "./project-execution.ts";
import { copyProjectKit, type ProjectKit } from "./project-packet.ts";
import { runFile, runNativeFile, sha256 } from "./native-tools.ts";

const object = (value: unknown): Record<string, unknown> => {
  assert.ok(typeof value === "object" && value !== null && !Array.isArray(value));
  return value as Record<string, unknown>;
};
type PeerLock = { readonly source: string; readonly profile: string; readonly packages: Readonly<Record<string, string>>;
  readonly snapshots: Readonly<Record<string, unknown>>; readonly overrides: Readonly<Record<string, string>> };
const peers = { "@mikro-orm/core": "7.2.13", "@mikro-orm/postgresql": "7.2.13" };
// Qualification-only finite psql transport. Ordinary project/author packets do not acquire this tool.
const finiteTool = { key: "node-or-bun@0.3.0", integrity: "sha512-S+HwdxiTCU2dgWsaMcR4OrJHch13POOW0i0rVYA31UqquNKN7YUoO6HMK1JLPQP9W77bMkLnEPy1ffv+1L9EAw==" };

/** Keep the ordinary project packet unchanged; qualify a separate optional peer installation. */
async function installDurableProject(repository: string, directory: string, pnpm: Pnpm, project: ProjectKit) {
  await copyProjectKit(project, directory);
  const source = join(repository, "tests/fixtures/packaged-artifact/vendor/lmu-postgres-peer-lock.json");
  const approvedBytes = await readFile(source);
  const approved = JSON.parse(approvedBytes.toString("utf8")) as PeerLock;
  const manifestPath = join(directory, "package.json");
  const workspacePath = join(directory, "pnpm-workspace.yaml");
  const lockPath = join(directory, "pnpm-lock.yaml");
  const original = object(parse(await readFile(lockPath, "utf8")));
  const manifest = object(JSON.parse(await readFile(manifestPath, "utf8")));
  await writeFile(manifestPath, JSON.stringify({ ...manifest, dependencies: { ...object(manifest.dependencies), ...peers },
    devDependencies: { ...object(manifest.devDependencies ?? {}), "node-or-bun": "0.3.0" } }, null, 2));
  const workspace = object(parse(await readFile(workspacePath, "utf8")));
  await writeFile(workspacePath, stringify({ ...workspace, overrides: { ...object(workspace.overrides), ...approved.overrides } }));
  const common = ["--ignore-scripts", "--ignore-pnpmfile", "--strict-peer-dependencies"];
  // Resolve a fresh peer context; the copied ordinary lock intentionally has no SQL peers.
  await rm(lockPath);
  await pnpm(["install", "--lockfile-only", ...common], directory);
  const lockBytes = await readFile(lockPath);
  const lock = object(parse(lockBytes.toString("utf8")));
  assert.equal(lock.patchedDependencies, undefined, "The public SQL cohort is unpatched");
  const packages = object(lock.packages);
  const oldPackages = object(original.packages);
  assert.deepEqual(Object.keys(packages).sort(), [...new Set([...Object.keys(oldPackages), ...Object.keys(approved.packages), finiteTool.key])].sort());
  assert.deepEqual(object(object(packages[finiteTool.key]).resolution), { integrity: finiteTool.integrity });
  for (const [key, value] of Object.entries(oldPackages)) assert.deepEqual(packages[key], value);
  for (const [key, integrity] of Object.entries(approved.packages))
    assert.deepEqual(object(object(packages[key]).resolution), { integrity });
  const oldSnapshots = object(original.snapshots);
  const snapshots = object(lock.snapshots);
  const priorLmu = Object.keys(oldSnapshots).find(key => key.startsWith("live-module-updates@file:"));
  assert.ok(priorLmu);
  const lmu = Object.keys(snapshots).filter(key => key.startsWith(priorLmu));
  assert.equal(lmu.length, 1);
  const lmuKey = lmu[0]!;
  const lmuSnapshot = object(snapshots[lmuKey]);
  // pnpm may represent optional peer edges separately from required dependencies.
  const requiredEdges = object(lmuSnapshot.dependencies ?? {});
  const optionalEdges = object(lmuSnapshot.optionalDependencies ?? {});
  assert.ok(Object.keys(requiredEdges).every(key => !(key in optionalEdges)), "No duplicate peer edges");
  assert.deepEqual({ ...requiredEdges, ...optionalEdges }, {
    "@mikro-orm/core": "7.2.13", "@mikro-orm/postgresql": "7.2.13(@mikro-orm/core@7.2.13)",
  }, "Exact LMU SQL peer context: " + JSON.stringify({ key: lmuKey, snapshot: lmuSnapshot }));
  assert.deepEqual(Object.keys(snapshots).sort(), [...new Set([...Object.keys(oldSnapshots).filter(key => key !== priorLmu),
    lmuKey, ...Object.keys(approved.snapshots), finiteTool.key])].sort());
  assert.deepEqual(snapshots[finiteTool.key], {});
  for (const [key, value] of Object.entries(oldSnapshots)) if (key !== priorLmu) assert.deepEqual(snapshots[key], value);
  for (const [key, value] of Object.entries(approved.snapshots)) assert.deepEqual(snapshots[key], value);
  await pnpm(["install", "--frozen-lockfile", ...common], directory);
  assert.deepEqual(await readFile(lockPath), lockBytes);
  const worker = join(directory, "qualification", "project-postgres.ts");
  // Retain the LMU-owned TEST helper plus one narrow local before-query transport drop.
  // Source: agent-teams-ai/live-module-updates@1bdad4636500efd4adad0270d6f1aa18494dfab2
  // tests/module/postgres-host-proxy.ts (Apache-2.0); upstream base sha256:0135084a6629000db2e2587dfe300031f7ed3789b915e79da6bc5b4d57644431.
  const proxySource = await readFile(join(repository, "tests/qualification/artifact/lmu-postgres-host-proxy.ts"));
  assert.equal(sha256(proxySource), "sha256:b01454352967a23bb34061342571f38d45fcb6279c516429667152f71ef871de");
  await writeFile(join(directory, "qualification", "lmu-postgres-host-proxy.ts"), proxySource, { flag: "wx" });
  const workerSource = await readFile(join(repository, "fixtures/composed-review-consumer/qualification/project-postgres.ts"), "utf8");
  const originalImport = "../../../tests/qualification/artifact/lmu-postgres-host-proxy.js";
  assert.equal(workerSource.split(originalImport).length, 2);
  await writeFile(worker, workerSource.replace(originalImport, "./lmu-postgres-host-proxy.js"), { flag: "wx" });
  await copyFile(join(repository, "fixtures/composed-review-consumer/qualification/personal-title-policy.ts"),
    join(directory, "qualification/personal-title-policy.ts"));
  await copyFile(join(repository, "fixtures/composed-review-consumer/qualification/personal-title-policy-controls.ts"),
    join(directory, "qualification/personal-title-policy-controls.ts"));
  await copyFile(join(repository, "fixtures/composed-review-consumer/qualification/project-cleanup-controls.ts"),
    join(directory, "qualification/project-cleanup-controls.ts"));
  await writeFile(join(directory, "qualification", "tsconfig.postgres.json"), JSON.stringify({
    extends: "./tsconfig.json", files: ["project-postgres.ts", "project-consumer.ts", "project-entry.ts", "project-controls.ts"],
  }));
  const compiler = join(directory, "node_modules/typescript/bin/tsc");
  const compiled = await runFile(execPath, [compiler, "--project", "qualification/tsconfig.postgres.json", "--listFiles", "--pretty", "false"],
    { cwd: directory, timeout: 60_000, maxBuffer: 4 * 1024 * 1024 }).catch(async (cause: unknown) => {
      const artifacts = env.EF_QUALIFICATION_ARTIFACT_DIR;
      if (artifacts !== undefined && isAbsolute(artifacts)) {
        await mkdir(artifacts, { recursive: true });
        const failure = cause !== null && typeof cause === "object" ? cause : {};
        const bounded = (key: "stdout" | "stderr") => {
          const value: unknown = Reflect.get(failure, key);
          return typeof value === "string" ? value.slice(0, 65536).replaceAll(directory, "<installed-project>").replaceAll(repository, "<producer>") : "";
        };
        const sourceHashes = Object.fromEntries(await Promise.all(["project-postgres.ts", "personal-title-policy.ts", "personal-title-policy-controls.ts", "project-cleanup-controls.ts"]
          .map(async file => [file, sha256(await readFile(join(directory, "qualification", file)))])));
        await writeFile(join(artifacts, "durable-project-typecheck-failure.json"), JSON.stringify({ phase: "installed-durable-project-typecheck",
          sourceHashes, manifest: sha256(await readFile(manifestPath)), lock: sha256(lockBytes), stdout: bounded("stdout"), stderr: bounded("stderr") }), { mode: 0o600 });
      }
      throw cause;
    });
  assert.ok(compiled.stdout.trim().split(/\r?\n/u).every(file => file.startsWith(directory + sep)),
    "Durable qualification uses installed declarations without producer source fallback");
  return { approvedSource: approved.source, approvedLock: sha256(approvedBytes), lock: sha256(lockBytes),
    worker: sha256(await readFile(worker)), ackFaultFixture: sha256(proxySource), compiler: sha256(await readFile(compiler)),
    personalPolicySource: sha256(await readFile(join(directory, "qualification/personal-title-policy.ts"))),
    cleanupControls: sha256(await readFile(join(directory, "qualification/project-cleanup-controls.ts"))),
    personalControls: sha256(await readFile(join(directory, "qualification/personal-title-policy-controls.ts"))) };
}

/** Private socket-only PostgreSQL cluster: explicit start/stop owns this daemon. */
export async function withPostgres<T>(bin: string, root: string, run: (socket: string) => Promise<T>,
  options: { readonly retainOnUnsettled?: () => Promise<boolean> } = {}): Promise<T> {
  assert.ok(isAbsolute(bin));
  const directory = await realpath(root);
  const data = join(directory, "data");
  // PostgreSQL's Unix socket pathname has a small platform limit. Caller scratch
  // paths hold the durable diagnostics; only this private endpoint lives in /tmp.
  const socket = await mkdtemp("/tmp/ef-pg-");
  const environment = { ...Object.fromEntries(Object.entries(env).filter(([key]) => !key.startsWith("PG"))),
    PGCONNECT_TIMEOUT: "5", LC_ALL: "C" };
  const command = (name: string, args: readonly string[]) => runFile(join(bin, name), args,
    { env: environment, timeout: 30_000, maxBuffer: 1024 * 1024 });
  // pg_ctl is the native supervisor of an intentionally surviving process, not a finite text workload.
  const control = (args: readonly string[]) => runNativeFile(join(bin, "pg_ctl"), args,
    { env: environment, timeout: 30_000, maxBuffer: 1024 * 1024, encoding: "utf8" });
  let startAttempted = false;
  let completed = false;
  try {
    await writeFile(join(directory, "socket-path.json"), JSON.stringify({ socket, data,
      log: join(directory, "server.log") }) + "\n", { flag: "wx", mode: 0o600 });
    for (const name of ["postgres", "initdb", "pg_ctl", "psql"])
      assert.match((await command(name, ["--version"])).stdout, /\(PostgreSQL\) 19\.0(?:\s|$)/u);
    await command("initdb", ["--pgdata", data, "--username", "ef_owner", "--auth-local=trust", "--auth-host=reject", "--encoding=UTF8", "--no-locale"]);
    await appendFile(join(data, "postgresql.conf"), "\nlisten_addresses = ''\nunix_socket_directories = '" +
      socket.replaceAll("'", "''") + "'\nunix_socket_permissions = 0700\nfsync = on\nfull_page_writes = on\nsynchronous_commit = on\n");
    startAttempted = true;
    await control(["start", "--pgdata", data, "--log", join(directory, "server.log"), "--wait", "--timeout=20"]);
    const native = await command("psql", ["--no-psqlrc", "--no-password", "--quiet", "--tuples-only", "--no-align",
      "--host", socket, "--username", "ef_owner", "--dbname", "postgres", "--set", "ON_ERROR_STOP=1",
      "--command", "SELECT current_setting('server_version_num'), current_setting('fsync'), current_setting('full_page_writes'), current_setting('synchronous_commit'), current_setting('listen_addresses')"]);
    assert.equal(native.stdout.trim(), "190000|on|on|on|");
    const result = await run(socket);
    completed = true;
    return result;
  } finally {
    // The optional TEST caller owns its settlement witness. Uncertainty retains
    // the private endpoint; existing callers keep their original stop behavior.
    let retain = false;
    if (startAttempted && options.retainOnUnsettled !== undefined) {
      try { retain = await options.retainOnUnsettled(); } catch { retain = true; }
    }
    if (retain) {
      process.stderr.write(`Private PostgreSQL retained for unresolved TEST owner: ${directory}; socket: ${socket}\n`);
      if (completed) throw new Error("workspace-test-unsettled-owner");
    } else {
    if (startAttempted) {
      const status = () => control(["status", "--pgdata", data]).then(() => "running", (cause: unknown) => {
        if (cause instanceof Error && "code" in cause && cause.code === 3) return "stopped";
        throw cause;
      });
      if (await status() === "running") await control(["stop", "--pgdata", data, "--mode=fast", "--wait", "--timeout=20"]);
      // A failed/uncertain stop must retain the endpoint for diagnosis/recovery.
      assert.equal(await status(), "stopped", "Private PostgreSQL shutdown must be confirmed before socket cleanup");
    }
    await rm(socket, { recursive: true });
    }
  }
}

export async function qualifyDurableProject(input: {
  readonly repository: string; readonly temporary: string; readonly pnpm: Pnpm; readonly project: ProjectKit;
  readonly requests: ProjectRequests; readonly bin: string;
}) {
  const directory = join(input.temporary, "durable-project");
  const root = join(input.temporary, "durable-state");
  const cluster = join(input.temporary, "durable-database");
  const stagingRoot = join(input.temporary, "durable-verification");
  await mkdir(root); await mkdir(cluster); await mkdir(stagingRoot);
  const install = await installDurableProject(input.repository, directory, input.pnpm, input.project);
  const path = join(root, "inputs.json");
  const worker = join(directory, "qualification-output/qualification/project-postgres.js");
  const borrowed = join(root, "borrowed.txt");
  await writeFile(borrowed, "borrowed project data", { flag: "wx" });
  for (const name of ["review", "quota", "ack", "ack-before", "ack-crash", "personal-reserve", "personal-before", "personal-after", "shared-review", "shared-quota"]) await writeFile(join(root, name + ".lock"), "", { flag: "wx", mode: 0o600 });
  return withPostgres(input.bin, cluster, async socket => {
    const bytes = JSON.stringify({ fixture: { ...input.requests, stagingRoot, directory: root }, root, socket, postgresBin: input.bin });
    await writeFile(path, bytes, { flag: "wx", mode: 0o600 });
    const initialized = await runFile(execPath, [worker, path, "install"], { cwd: directory, timeout: 60_000 });
    const personalPolicy = object(object(JSON.parse(initialized.stdout)).personalPolicy);
    assert.equal(personalPolicy.effects, 1);
    assert.equal(personalPolicy.storageFailureNoEffect, true);
    type Domain = "review" | "quota" | "ack" | "ack-before" | "ack-crash" | "personal-reserve" | "personal-before" | "personal-after" | "shared";
    const lockArgs = (name: string) => ["--no-fork", "--nonblock", "--conflict-exit-code=73", join(root, name + ".lock")];
    // Both stable native locks are inherited by the same exec'd test process.
    const launch = (domain: Domain, phase: string) => runFile("flock", [
      ...lockArgs(domain === "shared" ? "shared-review" : domain),
      ...(domain === "shared" ? ["flock", ...lockArgs("shared-quota")] : []), execPath, worker, path, domain, phase],
    { cwd: directory, timeout: 90_000, maxBuffer: 1024 * 1024 });
    async function run(domain: Domain, phase: string) {
      const result = await launch(domain, phase).catch((error: unknown) => {
        // Emit only the line of the known qualification harness, never raw child output.
        const location = domain === "shared" && error instanceof Error && "stderr" in error && typeof error.stderr === "string"
          ? /at (?:async )?observePartialSharedRollout \([^\r\n]*\/qualification\/project-postgres\.js:(\d{1,5}):\d+\)/u.exec(error.stderr) : null;
        if (location !== null) throw new Error("partial-shared-rollout-failed-at-line-" + location[1], { cause: error });
        throw error;
      });
      assert.equal(result.stderr, "");
      const observed = object(JSON.parse(result.stdout));
      assert.equal(observed.domain, domain); assert.equal(observed.phase, phase);
      assert.ok(typeof observed.pid === "number" && Number.isSafeInteger(observed.pid));
      return observed;
    }
    await assert.rejects(launch("personal-reserve", "personal-reserve-crash"), (error: unknown) => {
      assert.ok(error instanceof Error && "signal" in error && error.signal === "SIGKILL");
      return true;
    });
    const personalCrashPath = join(root, "personal-reservation-crash.json");
    const personalCrash = object(JSON.parse(await readFile(personalCrashPath, "utf8")));
    assert.ok(typeof personalCrash.pid === "number");
    assert.throws(() => process.kill(personalCrash.pid as number, 0), { code: "ESRCH" });
    const personalRestart = await run("personal-reserve", "personal-reserve-restart");
    assert.notEqual(personalRestart.pid, personalCrash.pid);
    assert.deepEqual(personalRestart.personal, personalCrash.personal);
    assert.deepEqual(personalRestart.candidate, personalCrash.candidate);
    assert.deepEqual(personalRestart.original, { status: "unknown" });
    assert.equal(personalRestart.restartedUpdates, 0);
    assert.equal(personalRestart.effects, 0);
    assert.equal(object(personalRestart.history).attempts, 0);
    assert.ok(typeof personalCrash.scratch === "string");
    assert.match(personalCrash.scratch, /^generation-[a-zA-Z0-9]{6}$/u);
    const personalScratch = join(root, personalCrash.scratch);
    assert.ok(Array.isArray(personalCrash.owned) && personalCrash.owned.length === 1);
    const personalMarker = object(personalCrash.owned[0]);
    assert.ok(typeof personalMarker.name === "string");
    assert.match(personalMarker.name, /^[a-f0-9]{64}\.txt$/u);
    assert.deepEqual(await readdir(personalScratch), [personalMarker.name]);
    assert.equal(await readFile(join(personalScratch, personalMarker.name), "utf8"), personalMarker.generationId);
    await rm(personalScratch, { recursive: true }); await rm(personalCrashPath);
    const personalBefore = await run("personal-before", "personal-revoke-before");
    assert.equal(personalBefore.publication, "rejected");
    const personalAfter = await run("personal-after", "personal-revoke-after");
    assert.equal(personalAfter.publication, "committed");
    for (const control of [personalBefore, personalAfter]) {
      assert.equal(control.disabled, true); assert.equal(control.titleReads, 0);
      assert.equal(control.effects, 0); assert.equal(control.receiverCalls, 0);
    }
    const personalDisabled = await run("personal-after", "personal-revoke-restart");
    assert.notEqual(personalDisabled.pid, personalAfter.pid);
    assert.deepEqual(personalDisabled.original, personalAfter.original);
    assert.deepEqual(personalDisabled.personal, personalAfter.personal);
    assert.equal(personalDisabled.evaluations, 0); assert.equal(personalDisabled.disabled, true);
    const quota = await run("quota", "seed");
    const seed = await run("review", "seed");
    const missing = await run("review", "missing");
    await assert.rejects(launch("review", "crash-before"), (error: unknown) => {
      assert.ok(error instanceof Error && "signal" in error && error.signal === "SIGKILL");
      assert.ok("code" in error && error.code === null && "killed" in error && error.killed === false);
      return true;
    });
    const witnessPath = join(root, "interrupted-rollback.json");
    const crash = object(JSON.parse(await readFile(witnessPath, "utf8")));
    const { pid, scratch, owned } = crash;
    assert.ok(typeof pid === "number" && Number.isSafeInteger(pid) && pid > 0);
    assert.throws(() => process.kill(pid, 0), { code: "ESRCH" });
    assert.ok(typeof scratch === "string");
    assert.match(scratch, /^generation-[a-zA-Z0-9]{6}$/u);
    const crashScratch = join(root, scratch);
    assert.ok(Array.isArray(owned) && owned.length === 2);
    const names: string[] = [];
    const generations: string[] = [];
    for (const raw of owned) {
      const marker = object(raw);
      const { name, generationId, device, inode } = marker;
      assert.ok(typeof name === "string" && typeof generationId === "string");
      assert.match(name, /^[a-f0-9]{64}\.txt$/u);
      const native = await stat(join(crashScratch, name), { bigint: true });
      assert.ok(native.isFile());
      assert.equal(String(native.dev), device); assert.equal(String(native.ino), inode);
      assert.equal(await readFile(join(crashScratch, name), "utf8"), generationId);
      names.push(name); generations.push(generationId);
    }
    assert.deepEqual(generations, ["multi-B", "multi-interrupted-A"]);
    assert.deepEqual((await readdir(crashScratch)).sort(), names.sort());
    assert.deepEqual(crash.head, seed.head); assert.deepEqual(crash.candidate, seed.candidate);
    assert.equal(crash.evaluations, 1); assert.equal(crash.effects, 0); assert.equal(crash.receiverCalls, 0);
    assert.equal(object(crash.history).attempts, 3);
    const reserved = object(crash.original);
    assert.equal(reserved.status, "known"); assert.equal(reserved.disposition, "reserved");
    assert.equal(reserved.receipt, undefined);
    const restarted = await run("review", "restart");
    // Only after the old process actually exited and its successor recovered may the fixture remove inert marker files.
    assert.deepEqual(restarted.interrupted, { ...reserved, disposition: "interrupted" });
    assert.ok(typeof restarted.ownerEpoch === "string" && typeof crash.ownerEpoch === "string");
    assert.ok(BigInt(restarted.ownerEpoch) > BigInt(crash.ownerEpoch));
    await rm(crashScratch, { recursive: true });
    await rm(witnessPath);
    const verified = await run("review", "verify-rollback");
    const disabled = await run("review", "verify-disabled");
    const ackUpdate = await run("ack", "ack-update");
    // Observe the actual canonical database independently of LMU and its local fault fixture.
    const canonicalAck = async (domain: "ack" | "ack-before" | "ack-crash" | "shared-review" | "shared-quota") => {
      const domainId = { ack: "project/review-ack", "ack-before": "project/review-ack-before", "ack-crash": "project/review-ack-crash",
        "shared-review": "project/shared-review", "shared-quota": "project/shared-quota" }[domain];
      const result = await runFile(join(input.bin, "psql"), ["--no-psqlrc", "--no-password", "--quiet",
        "--tuples-only", "--no-align", "--host", socket, "--username", "ef_owner", "--dbname", "postgres",
        "--set", "ON_ERROR_STOP=1", "--command",
        "SELECT document::text FROM lmu_authority_domains_v1 WHERE domain_id = '" + domainId + "'"],
      { env: Object.fromEntries(Object.entries(env).filter(([key]) => !key.startsWith("PG"))), timeout: 30_000 });
      assert.equal(result.stderr, "");
      return object(JSON.parse(result.stdout));
    };
    const verifyCanonicalAck = (canonical: Record<string, unknown>, observation: Record<string, unknown>) => {
      assert.deepEqual(canonical.head, observation.head);
      assert.deepEqual(canonical.candidate, observation.candidate);
      assert.ok(Array.isArray(canonical.originals) && canonical.originals.length === 1);
      const original = object(canonical.originals[0]);
      const publicOriginal = object(observation.original);
      assert.equal(original.disposition, "completed");
      assert.deepEqual(original.request, publicOriginal.request);
      assert.deepEqual(original.receipt, publicOriginal.receipt);
    };
    verifyCanonicalAck(await canonicalAck("ack"), ackUpdate);
    const ackBefore = await run("ack-before", "ack-before-update");
    verifyCanonicalAck(await canonicalAck("ack-before"), ackBefore);
    assert.deepEqual(ackBefore.faultObservation,{fault:"publish-before-query",commitObserved:false,commitReplyForwarded:false});
    const beforeWrite = object(ackBefore.beforeAuthorityWrite);
    assert.equal(object(beforeWrite.originalBefore).disposition,"reserved");
    assert.deepEqual(object(beforeWrite.originalAfter).request,object(beforeWrite.originalBefore).request);
    assert.equal(ackBefore.evaluations,2); assert.equal(ackBefore.released,2); assert.equal(ackBefore.effects,1);
    assert.equal(ackBefore.uncertainReplayVerified,true); assert.equal(ackBefore.firstPublicationRemainsUnknown,true);
    const ackRestart = await run("ack", "ack-restart");
    verifyCanonicalAck(await canonicalAck("ack"), ackRestart);
    assert.deepEqual(ackUpdate.faultObservation,
      { fault: "publish-commit", commitObserved: true, commitReplyForwarded: false });
    assert.equal(ackUpdate.firstPublicationRemainsUnknown, true);
    assert.equal(ackUpdate.uncertainReplayVerified, true);
    assert.deepEqual(ackRestart.original, ackUpdate.original);
    assert.deepEqual(ackRestart.personal, ackUpdate.personal, "Cold process retains the exact personal consent/attempt basis");
    assert.deepEqual(ackRestart.head, ackUpdate.head);
    assert.deepEqual(ackRestart.history, ackUpdate.history);
    assert.deepEqual(ackRestart.result, ackUpdate.result);
    assert.ok(typeof ackRestart.ownerEpoch === "string" && typeof ackUpdate.ownerEpoch === "string");
    assert.ok(BigInt(ackRestart.ownerEpoch) > BigInt(ackUpdate.ownerEpoch));
    assert.equal(ackUpdate.evaluations, 2); assert.equal(ackUpdate.released, 2);
    assert.equal(ackRestart.evaluations, 1); assert.equal(ackRestart.released, 1);
    assert.equal(ackUpdate.retainedACompleted, true);
    assert.equal(ackUpdate.receiverCalls, 2); assert.equal(ackUpdate.effects, 1);
    assert.equal(ackRestart.retainedACompleted, false);
    assert.equal(ackRestart.receiverCalls, 1); assert.equal(ackRestart.effects, 1);

    // Separate domain, same installed packages and actual LMU fault fixture.
    // Do not mistake a lost reply for rollback or a successful finalizer in a dead process.
    await assert.rejects(launch("ack-crash", "ack-crash-update"), (error: unknown) => {
      assert.ok(error instanceof Error && "signal" in error && error.signal === "SIGKILL");
      assert.ok("code" in error && error.code === null && "killed" in error && error.killed === false);
      return true;
    });
    const ackCrashPath = join(root, "ack-crash-witness.json");
    const ackCrash = object(JSON.parse(await readFile(ackCrashPath, "utf8")));
    assert.equal(ackCrash.domain, "ack-crash");
    assert.equal(ackCrash.phase, "ack-crash-update");
    const deadPid = ackCrash.pid;
    assert.ok(typeof deadPid === "number" && Number.isSafeInteger(deadPid) && deadPid > 0);
    assert.throws(() => process.kill(deadPid, 0), { code: "ESRCH" });
    assert.deepEqual(ackCrash.faultObservation,
      { fault: "publish-commit", commitObserved: true, commitReplyForwarded: false });
    assert.equal(ackCrash.firstPublication, "unknown");
    assert.equal(ackCrash.uncertainReplayVerified, true);
    assert.equal(ackCrash.serving, false);
    assert.equal(ackCrash.uncertainMutations, 1);
    assert.equal(ackCrash.evaluations, 2);
    assert.equal(ackCrash.receiverCalls, 0);
    assert.equal(ackCrash.effects, 0);
    // Read the canonical committed receipt with no serving process, before reconstruction.
    verifyCanonicalAck(await canonicalAck("ack-crash"), ackCrash);
    const ackScratch = ackCrash.scratch;
    assert.ok(typeof ackScratch === "string");
    assert.match(ackScratch, /^generation-[a-zA-Z0-9]{6}$/u);
    const ackDirectory = join(root, ackScratch);
    assert.ok(Array.isArray(ackCrash.owned) && ackCrash.owned.length === 2);
    const ackNames: string[] = [];
    const ackGenerations: string[] = [];
    for (const value of ackCrash.owned) {
      const marker = object(value);
      const { name, generationId } = marker;
      assert.ok(typeof name === "string" && typeof generationId === "string");
      assert.match(name, /^[a-f0-9]{64}\.txt$/u);
      const native = await stat(join(ackDirectory, name), { bigint: true });
      assert.ok(native.isFile());
      assert.equal(String(native.dev), marker.device);
      assert.equal(String(native.ino), marker.inode);
      assert.equal(await readFile(join(ackDirectory, name), "utf8"), generationId);
      ackNames.push(name); ackGenerations.push(generationId);
    }
    assert.deepEqual(ackGenerations, ["multi-A", "multi-B"]);
    assert.deepEqual((await readdir(ackDirectory)).sort(), ackNames.sort());
    const ackCrashRestart = await run("ack-crash", "ack-crash-restart");
    verifyCanonicalAck(await canonicalAck("ack-crash"), ackCrashRestart);
    assert.deepEqual(ackCrashRestart.original, ackCrash.original);
    assert.deepEqual(ackCrashRestart.head, ackCrash.head);
    assert.deepEqual(ackCrashRestart.candidate, ackCrash.candidate);
    assert.deepEqual(ackCrashRestart.result, ackUpdate.result);
    assert.ok(typeof ackCrashRestart.ownerEpoch === "string" && typeof ackCrash.ownerEpoch === "string");
    assert.ok(BigInt(ackCrashRestart.ownerEpoch) > BigInt(ackCrash.ownerEpoch));
    assert.equal(ackCrashRestart.evaluations, 1);
    assert.equal(ackCrashRestart.receiverCalls, 1);
    assert.equal(ackCrashRestart.effects, 1);
    assert.equal(ackCrashRestart.released, 1);
    // Process-bound descriptors died with their owner; only the disposable markers remain.
    await rm(ackDirectory, { recursive: true });
    await rm(ackCrashPath);
    // The two domains have their own canonical rows. Observe both before a new owner starts.
    await assert.rejects(launch("shared", "partial"), (error: unknown) => {
      assert.ok(error instanceof Error && "signal" in error && error.signal === "SIGKILL");
      assert.ok("code" in error && error.code === null && "killed" in error && error.killed === false);
      return true;
    });
    const sharedPath = join(root, "partial-shared-rollout.json");
    const partial = object(JSON.parse(await readFile(sharedPath, "utf8")));
    assert.equal(partial.domain, "shared"); assert.equal(partial.phase, "partial");
    const sharedPid = partial.pid;
    assert.ok(typeof sharedPid === "number" && Number.isSafeInteger(sharedPid) && sharedPid > 0);
    assert.throws(() => process.kill(sharedPid, 0), { code: "ESRCH" });
    const partialReview = object(partial.review);
    const partialQuota = object(partial.quota);
    const verifyUnchangedQuota = async (value: Record<string, unknown>) => {
      const canonical = await canonicalAck("shared-quota");
      assert.deepEqual(canonical.head, value.head); assert.deepEqual(canonical.candidate, value.candidate);
      assert.deepEqual(canonical.originals, []);
      assert.deepEqual(value.original, { status: "unknown" });
      assert.equal(object(value.history).attempts, 0);
    };
    verifyCanonicalAck(await canonicalAck("shared-review"), partialReview);
    await verifyUnchangedQuota(partialQuota);
    assert.deepEqual(partialQuota, partial.beforeQuota);
    assert.equal(object(partialReview.head).generationId, "shared-review-C");
    assert.equal(object(partialQuota.head).generationId, "quota-A");
    assert.deepEqual(partialReview.digests, [input.requests.sharedUpdate.base.digest, input.requests.sharedUpdate.review.digest].sort());
    assert.deepEqual(partialQuota.digests, [input.requests.base.digest, input.requests.multi.quota.digest].sort());
    assert.equal(partial.effects, 1); assert.equal(partial.receiverCalls, 1);
    const sharedScratch = partial.scratch;
    assert.ok(typeof sharedScratch === "string");
    assert.match(sharedScratch, /^generation-[a-zA-Z0-9]{6}$/u);
    const sharedDirectory = join(root, sharedScratch);
    assert.ok(Array.isArray(partial.owned) && partial.owned.length === 2);
    const sharedMarkerNames: string[] = [];
    const sharedGenerations: string[] = [];
    for (const value of partial.owned) {
      const marker = object(value);
      const { name, generationId } = marker;
      assert.ok(typeof name === "string" && typeof generationId === "string");
      assert.match(name, /^[a-f0-9]{64}\.txt$/u);
      const native = await stat(join(sharedDirectory, name), { bigint: true });
      assert.ok(native.isFile());
      assert.equal(String(native.dev), marker.device); assert.equal(String(native.ino), marker.inode);
      assert.equal(await readFile(join(sharedDirectory, name), "utf8"), generationId);
      sharedMarkerNames.push(name); sharedGenerations.push(generationId);
    }
    assert.deepEqual(sharedGenerations.sort(), ["quota-A", "shared-review-C"]);
    assert.deepEqual((await readdir(sharedDirectory)).sort(), sharedMarkerNames.sort());

    const absent = await run("shared", "missing");
    const missingReview = object(absent.review);
    const missingQuota = object(absent.quota);
    assert.equal(absent.missingRefused, true);
    assert.deepEqual(absent.evaluations, []);
    assert.equal(absent.effects, 0); assert.equal(absent.released, 0);
    assert.deepEqual(missingReview.original, partialReview.original);
    assert.deepEqual(missingReview.head, partialReview.head);
    assert.deepEqual(missingQuota.head, partialQuota.head);
    verifyCanonicalAck(await canonicalAck("shared-review"), missingReview);
    await verifyUnchangedQuota(missingQuota);

    const resumed = await run("shared", "resume");
    const resumedReview = object(resumed.review);
    const resumedQuota = object(resumed.quota);
    const resumedBeforeReview = object(resumed.beforeReview);
    const resumedBeforeQuota = object(resumed.beforeQuota);
    assert.deepEqual(resumedBeforeReview.head, partialReview.head);
    assert.deepEqual(resumedBeforeReview.original, partialReview.original);
    assert.deepEqual(resumedBeforeQuota.head, partialQuota.head);
    assert.deepEqual(resumedBeforeQuota.digests, partialQuota.digests);
    assert.deepEqual(resumedBeforeQuota.original, { status: "unknown" });
    assert.deepEqual(resumedReview.original, partialReview.original);
    assert.deepEqual(resumedReview.head, partialReview.head);
    assert.deepEqual(resumedQuota.digests, [input.requests.sharedUpdate.base.digest, input.requests.sharedUpdate.quota.digest].sort());
    assert.equal(object(resumedQuota.head).generationId, "shared-quota-B");
    assert.equal(resumed.released, 3); assert.equal(resumed.effects, 1);
    verifyCanonicalAck(await canonicalAck("shared-review"), resumedReview);
    verifyCanonicalAck(await canonicalAck("shared-quota"), resumedQuota);
    // Only the disposable inert markers remain from the actual dead owner.
    await rm(sharedDirectory, { recursive: true }); await rm(sharedPath);

    const finalShared = await run("shared", "verify");
    const finalReview = object(finalShared.review);
    const finalQuota = object(finalShared.quota);
    for (const [before, after] of [[resumedReview, finalReview], [resumedQuota, finalQuota]] as const) {
      assert.deepEqual(after.head, before.head); assert.deepEqual(after.candidate, before.candidate);
      assert.deepEqual(after.history, before.history); assert.deepEqual(after.original, before.original);
      assert.deepEqual(after.digests, before.digests);
    }
    for (const states of [[partialReview, missingReview, resumedReview, finalReview], [partialQuota, missingQuota, resumedQuota, finalQuota]]) {
      for (let i = 1; i < states.length; i++) {
        const before = states[i - 1]!.ownerEpoch; const after = states[i]!.ownerEpoch;
        assert.ok(typeof before === "string" && typeof after === "string" && BigInt(after) > BigInt(before));
      }
    }
    assert.deepEqual(finalShared.result, resumed.result);
    assert.deepEqual(finalShared.evaluations, [input.requests.sharedUpdate.review.digest, input.requests.sharedUpdate.quota.digest]);
    assert.equal(finalShared.released, 2); assert.equal(finalShared.effects, 0); assert.equal(finalShared.receiverCalls, 0);
    assert.deepEqual(resumed.oldLock, partial.oldLock); assert.deepEqual(resumed.desiredLock, partial.desiredLock);
    assert.deepEqual(finalShared.desiredLock, partial.desiredLock);
    verifyCanonicalAck(await canonicalAck("shared-review"), finalReview);
    verifyCanonicalAck(await canonicalAck("shared-quota"), finalQuota);
    const sibling = await run("quota", "restart");
    const rows = [quota, seed, missing, restarted, verified, disabled, sibling];
    assert.equal(new Set([...rows.map(row => row.pid), pid, ackUpdate.pid, ackRestart.pid, deadPid, ackCrashRestart.pid,
      sharedPid, absent.pid, resumed.pid, finalShared.pid]).size,
      rows.length + 9, "Each observation is a different actual process");
    assert.deepEqual(missing.head, seed.head);
    assert.deepEqual(missing.candidate, seed.candidate);
    assert.deepEqual(missing.history, seed.history);
    for (const next of [missing, restarted, verified, disabled]) {
      assert.deepEqual(next.committed, seed.committed); assert.deepEqual(next.rejected, seed.rejected);
    }
    assert.notDeepEqual(restarted.head, seed.head);
    assert.equal(object(restarted.candidate).generationId, "multi-rollback-A");
    assert.equal(object(seed.history).attempts, 2);
    assert.equal(object(restarted.history).attempts, 4);
    const interruptedBytes = object(crash.history).reservedBytes;
    const recoveredBytes = object(restarted.history).reservedBytes;
    assert.ok(typeof interruptedBytes === "number" && typeof recoveredBytes === "number" && recoveredBytes > interruptedBytes);
    for (const next of [verified, disabled]) {
      assert.deepEqual(next.head, restarted.head); assert.deepEqual(next.candidate, restarted.candidate);
      assert.deepEqual(next.history, restarted.history); assert.deepEqual(next.rolledBack, restarted.rolledBack);
      assert.deepEqual(next.interrupted, restarted.interrupted);
    }
    assert.equal(object(restarted.rolledBack).status, "known");
    assert.equal(object(object(restarted.rolledBack).receipt).status, "committed");
    assert.deepEqual(sibling.head, quota.head); assert.deepEqual(sibling.candidate, quota.candidate);
    assert.deepEqual(sibling.history, quota.history);
    assert.deepEqual(sibling.result, quota.result);
    assert.deepEqual(restarted.result, seed.result);
    assert.deepEqual(restarted.rollbackResult, { status: "returned", generationId: "multi-rollback-A",
      value: { finding: "Title length 90 exceeds 80", published: true } });
    assert.deepEqual(verified.result, restarted.rollbackResult);
    assert.equal(verified.enabled, false);
    assert.equal(disabled.enabled, false);
    assert.deepEqual(missing.result, { missingCommittedCandidateRefused: true, requested: seed.candidate, reason: "unselected-project-candidate" });
    assert.deepEqual(disabled.result, { disabled: true });
    assert.equal(seed.released, 3); assert.equal(restarted.released, 2);
    assert.equal(verified.released, 1);
    assert.equal(missing.evaluations, 0); assert.equal(disabled.evaluations, 0);
    assert.equal(missing.receiverCalls, 0); assert.equal(disabled.receiverCalls, 0);
    assert.equal(restarted.receiverCalls, 4); assert.equal(restarted.effects, 2);
    assert.equal(await readFile(borrowed, "utf8"), "borrowed project data");
    assert.equal(await readFile(path, "utf8"), bytes, "The immutable fixture configuration was not rewritten during restart");
    assert.deepEqual(await readdir(stagingRoot), []);
    return { profile: "installed-lmu-postgres-multi-domain-v5", postgres: "19.0", node: process.version, ...install, personalPolicy,
      personalReservationInterruption: { before: personalCrash, after: personalRestart, signal: "SIGKILL", noRepeatedUpdate: true },
      personalRevocation: { beforeCas: personalBefore, afterCas: personalAfter, coldRestart: personalDisabled },
      fixture: "sha256:" + createHash("sha256").update(bytes).digest("hex"), rows,
      crash: { pid, signal: "SIGKILL", before: reserved, after: restarted.interrupted, originalHead: crash.head,
        priorEpoch: crash.ownerEpoch, recoveredEpoch: restarted.ownerEpoch, processExited: true,
        observedOwnedMarkers: generations, candidateNotEvaluated: true, receiverCalls: crash.receiverCalls, fixtureMarkersRemoved: true },
      acknowledgement: { beforeWrite: ackBefore, update: ackUpdate, restart: ackRestart, canonicalReadbackVerified: true,
        processDeath: { before: ackCrash, after: ackCrashRestart, signal: "SIGKILL", fixtureMarkersRemoved: true } },
      partialSharedRollout: { partial, missing: absent, resumed, verified: finalShared,
        signal: "SIGKILL", canonicalReadbackVerified: true, fixtureMarkersRemoved: true },
      borrowedPreserved: true, stagingEmpty: true };
  });
}
