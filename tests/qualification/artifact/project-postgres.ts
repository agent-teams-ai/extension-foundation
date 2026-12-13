import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { appendFile, mkdir, readFile, readdir, realpath, rm, stat, writeFile } from "node:fs/promises";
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
  await writeFile(manifestPath, JSON.stringify({ ...manifest, dependencies: { ...object(manifest.dependencies), ...peers } }, null, 2));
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
  assert.deepEqual(Object.keys(packages).sort(), [...new Set([...Object.keys(oldPackages), ...Object.keys(approved.packages)])].sort());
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
    lmuKey, ...Object.keys(approved.snapshots)])].sort());
  for (const [key, value] of Object.entries(oldSnapshots)) if (key !== priorLmu) assert.deepEqual(snapshots[key], value);
  for (const [key, value] of Object.entries(approved.snapshots)) assert.deepEqual(snapshots[key], value);
  await pnpm(["install", "--frozen-lockfile", ...common], directory);
  assert.deepEqual(await readFile(lockPath), lockBytes);
  const worker = join(directory, "qualification", "project-postgres.ts");
  // Retain the exact LMU-owned TEST helper, not a new PostgreSQL protocol implementation.
  // Source: agent-teams-ai/live-module-updates@1bdad4636500efd4adad0270d6f1aa18494dfab2
  // tests/module/postgres-host-proxy.ts (Apache-2.0).
  const proxySource = await readFile(join(repository, "tests/qualification/artifact/lmu-postgres-host-proxy.ts"));
  assert.equal(sha256(proxySource), "sha256:0135084a6629000db2e2587dfe300031f7ed3789b915e79da6bc5b4d57644431");
  await writeFile(join(directory, "qualification", "lmu-postgres-host-proxy.ts"), proxySource, { flag: "wx" });
  const workerSource = await readFile(join(repository, "fixtures/composed-review-consumer/qualification/project-postgres.ts"), "utf8");
  const originalImport = "../../../tests/qualification/artifact/lmu-postgres-host-proxy.js";
  assert.equal(workerSource.split(originalImport).length, 2);
  await writeFile(worker, workerSource.replace(originalImport, "./lmu-postgres-host-proxy.js"), { flag: "wx" });
  await writeFile(join(directory, "qualification", "tsconfig.postgres.json"), JSON.stringify({
    extends: "./tsconfig.json", files: ["project-postgres.ts", "project-consumer.ts", "project-entry.ts", "project-controls.ts"],
  }));
  const compiler = join(directory, "node_modules/typescript/bin/tsc");
  const compiled = await runFile(execPath, [compiler, "--project", "qualification/tsconfig.postgres.json", "--listFiles", "--pretty", "false"],
    { cwd: directory, timeout: 60_000, maxBuffer: 4 * 1024 * 1024 });
  assert.ok(compiled.stdout.trim().split(/\r?\n/u).every(file => file.startsWith(directory + sep)),
    "Durable qualification uses installed declarations without producer source fallback");
  return { approvedSource: approved.source, approvedLock: sha256(approvedBytes), lock: sha256(lockBytes),
    worker: sha256(await readFile(worker)), ackFaultFixture: sha256(proxySource), compiler: sha256(await readFile(compiler)) };
}

/** Private socket-only PostgreSQL cluster: explicit start/stop owns this daemon. */
async function withPostgres<T>(bin: string, root: string, run: (socket: string) => Promise<T>): Promise<T> {
  assert.ok(isAbsolute(bin));
  const directory = await realpath(root);
  const data = join(directory, "data");
  const socket = join(directory, "socket");
  await mkdir(socket, { mode: 0o700 });
  const environment = { ...Object.fromEntries(Object.entries(env).filter(([key]) => !key.startsWith("PG"))),
    PGCONNECT_TIMEOUT: "5", LC_ALL: "C" };
  const command = (name: string, args: readonly string[]) => runFile(join(bin, name), args,
    { env: environment, timeout: 30_000, maxBuffer: 1024 * 1024 });
  // pg_ctl is the native supervisor of an intentionally surviving process, not a finite text workload.
  const control = (args: readonly string[]) => runNativeFile(join(bin, "pg_ctl"), args,
    { env: environment, timeout: 30_000, maxBuffer: 1024 * 1024, encoding: "utf8" });
  for (const name of ["postgres", "initdb", "pg_ctl", "psql"])
    assert.match((await command(name, ["--version"])).stdout, /\(PostgreSQL\) 19\.0(?:\s|$)/u);
  await command("initdb", ["--pgdata", data, "--username", "ef_owner", "--auth-local=trust", "--auth-host=reject", "--encoding=UTF8", "--no-locale"]);
  await appendFile(join(data, "postgresql.conf"), "\nlisten_addresses = ''\nunix_socket_directories = '" +
    socket.replaceAll("'", "''") + "'\nunix_socket_permissions = 0700\nfsync = on\nfull_page_writes = on\nsynchronous_commit = on\n");
  let startAttempted = false;
  try {
    startAttempted = true;
    await control(["start", "--pgdata", data, "--log", join(directory, "server.log"), "--wait", "--timeout=20"]);
    const native = await command("psql", ["--no-psqlrc", "--no-password", "--quiet", "--tuples-only", "--no-align",
      "--host", socket, "--username", "ef_owner", "--dbname", "postgres", "--set", "ON_ERROR_STOP=1",
      "--command", "SELECT current_setting('server_version_num'), current_setting('fsync'), current_setting('full_page_writes'), current_setting('synchronous_commit'), current_setting('listen_addresses')"]);
    assert.equal(native.stdout.trim(), "190000|on|on|on|");
    return await run(socket);
  } finally {
    if (startAttempted) {
      const status = await control(["status", "--pgdata", data]).then(() => "running", (cause: unknown) => {
        if (cause instanceof Error && "code" in cause && cause.code === 3) return "stopped";
        throw cause;
      });
      if (status === "running") await control(["stop", "--pgdata", data, "--mode=fast", "--wait", "--timeout=20"]);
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
  for (const name of ["review", "quota", "ack", "ack-crash"]) await writeFile(join(root, name + ".lock"), "", { flag: "wx", mode: 0o600 });
  return withPostgres(input.bin, cluster, async socket => {
    const bytes = JSON.stringify({ fixture: { ...input.requests, stagingRoot, directory: root }, root, socket });
    await writeFile(path, bytes, { flag: "wx", mode: 0o600 });
    await runFile(execPath, [worker, path, "install"], { cwd: directory, timeout: 60_000 });
    const launch = (domain: "review" | "quota" | "ack" | "ack-crash", phase: string) => runFile("flock", ["--no-fork", "--nonblock", "--conflict-exit-code=73",
      join(root, domain + ".lock"), execPath, worker, path, domain, phase],
    { cwd: directory, timeout: 90_000, maxBuffer: 1024 * 1024 });
    async function run(domain: "review" | "quota" | "ack" | "ack-crash", phase: string) {
      const result = await launch(domain, phase);
      assert.equal(result.stderr, "");
      const observed = object(JSON.parse(result.stdout));
      assert.equal(observed.domain, domain); assert.equal(observed.phase, phase);
      assert.ok(typeof observed.pid === "number" && Number.isSafeInteger(observed.pid));
      return observed;
    }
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
    const canonicalAck = async (domain: "ack" | "ack-crash") => {
      const result = await runFile(join(input.bin, "psql"), ["--no-psqlrc", "--no-password", "--quiet",
        "--tuples-only", "--no-align", "--host", socket, "--username", "ef_owner", "--dbname", "postgres",
        "--set", "ON_ERROR_STOP=1", "--command",
        domain === "ack"
          ? "SELECT document::text FROM lmu_authority_domains_v1 WHERE domain_id = 'project/review-ack'"
          : "SELECT document::text FROM lmu_authority_domains_v1 WHERE domain_id = 'project/review-ack-crash'"],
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
    const ackRestart = await run("ack", "ack-restart");
    verifyCanonicalAck(await canonicalAck("ack"), ackRestart);
    assert.deepEqual(ackUpdate.faultObservation,
      { fault: "publish-commit", commitObserved: true, commitReplyForwarded: false });
    assert.equal(ackUpdate.firstPublicationRemainsUnknown, true);
    assert.equal(ackUpdate.uncertainReplayVerified, true);
    assert.deepEqual(ackRestart.original, ackUpdate.original);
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
    const sibling = await run("quota", "restart");
    const rows = [quota, seed, missing, restarted, verified, disabled, sibling];
    assert.equal(new Set([...rows.map(row => row.pid), pid, ackUpdate.pid, ackRestart.pid, deadPid, ackCrashRestart.pid]).size,
      rows.length + 5, "Each observation is a different actual process");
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
    return { profile: "installed-lmu-postgres-multi-domain-v4", postgres: "19.0", node: process.version, ...install,
      fixture: "sha256:" + createHash("sha256").update(bytes).digest("hex"), rows,
      crash: { pid, signal: "SIGKILL", before: reserved, after: restarted.interrupted, originalHead: crash.head,
        priorEpoch: crash.ownerEpoch, recoveredEpoch: restarted.ownerEpoch, processExited: true,
        observedOwnedMarkers: generations, candidateNotEvaluated: true, receiverCalls: crash.receiverCalls, fixtureMarkersRemoved: true },
      acknowledgement: { update: ackUpdate, restart: ackRestart, canonicalReadbackVerified: true,
        processDeath: { before: ackCrash, after: ackCrashRestart, signal: "SIGKILL", fixtureMarkersRemoved: true } },
      borrowedPreserved: true, stagingEmpty: true };
  });
}
