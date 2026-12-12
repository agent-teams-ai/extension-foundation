import assert from "node:assert/strict";
import { cp, mkdir, readFile, readdir, realpath, rm, writeFile } from "node:fs/promises";
import { join, sep } from "node:path";
import { execPath } from "node:process";
import { fileURLToPath } from "node:url";
import type { CatalogCheckpoint, CatalogSnapshot } from "@extension-foundation/catalog";
import type { CustodyInput } from "./custody-host.ts";
import { runFile, sha256 } from "../artifact/native-tools.ts";
import { CatalogRepositoryFixture, createFixtureKeys, createFixtureRoot, createPublication } from "./repository-fixture.ts";

const object = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === "object" && !Array.isArray(value);
const decode = (value: string): Record<string, unknown> => { const parsed: unknown = JSON.parse(value); assert.ok(object(parsed)); return parsed; };
const file = async (path: string): Promise<Record<string, unknown>> => decode(await readFile(path, "utf8"));
async function until(check: () => Promise<boolean>): Promise<void> {
  for (let turn = 0; turn < 500; turn++) {
    if (await check()) return;
    await new Promise(resolve => setTimeout(resolve, 10));
  }
  assert.fail("The real child did not reach its bounded persistence boundary");
}

/** Installed TEST Host, actual child exits, official TUF refresh and independent filesystem oracles. */
export async function qualifyCatalogCustody(temporary: string, consumer: string) {
  const owned = join(temporary, "custody");
  await mkdir(owned);
  const state = join(owned, "state");
  const control = join(owned, "protected-control");
  const server = new CatalogRepositoryFixture();
  await server.start();
  const instant = Date.now();
  const keys = createFixtureKeys();
  const root = createFixtureRoot(1, keys, new Date(instant + 3_600_000).toISOString());
  const source = server.descriptor("authority.custody", root);
  const query = { extensionId: "extension.review", namespacePath: ["namespace.tools"] };
  const snapshot = (version: number, authorityId = source.authorityId): CatalogSnapshot => ({
    schemaVersion: 2, authorityId, version, createdAt: new Date(instant - 60_000).toISOString(), expiresAt: new Date(instant + 3_600_000).toISOString(),
    releases: [{ ...query, publisherId: "publisher/fixture", releaseVersion: "1.0.0", repository: "registry.example/review",
      digest: "sha256:" + "a".repeat(64), status: "active" }],
    window: { id: "window.custody", target: "node/fixture", complete: true, plugins: [query] },
  });
  server.files.set("/metadata/1.root.json", root);
  const checkpoints = new Map<number, CatalogCheckpoint>();
  const publish = (version: number, metadataVersion = version, authorityId = source.authorityId) => {
    const publication = createPublication(snapshot(version, authorityId), keys, { metadataVersion });
    server.publish(publication);
    const checkpoint = { authorityId, version, contentDigest: sha256(publication.catalogBytes) };
    if (authorityId === source.authorityId) checkpoints.set(version, checkpoint);
    return checkpoint;
  };
  const checkpoint = (version: number | null): CatalogCheckpoint | null => {
    if (version === null) return null;
    const found = checkpoints.get(version); assert.ok(found); return found;
  };
  const completedExits = new WeakSet<object>();
  const observations: Record<string, unknown>[] = [];
  const invoke = async (patch: Partial<CustodyInput> & Pick<CustodyInput, "operationId">, interrupted = false) => {
    const input: CustodyInput = { source, stateDirectory: state, controlDirectory: control, mode: "refresh", ...patch };
    let stdout: string;
    try {
      const result = await runFile(execPath, [join(consumer, "output/custody-consumer.js"), JSON.stringify(input)],
        { cwd: consumer, timeout: 30_000, maxBuffer: 1_048_576 });
      assert.equal(interrupted, false, "The failpoint must end the actual child before its normal return");
      stdout = result.stdout;
    } catch (error) {
      if (!interrupted) throw error;
      assert.ok(object(error));
      assert.equal(error.code, 86);
      assert.equal(error.signal, null);
      assert.equal(typeof error.stdout, "string");
      stdout = error.stdout as string;
    }
    const observed = decode(stdout);
    assert.equal(typeof observed.processId, "number");
    assert.ok(Array.isArray(observed.publicRoots));
    assert.equal(observed.publicRoots.length, 2);
    for (const entry of observed.publicRoots) {
      assert.equal(typeof entry, "string");
      assert.ok((await realpath(fileURLToPath(entry as string))).startsWith(join(consumer, "node_modules") + sep));
    }
    if (interrupted) {
      assert.equal(observed.status, "interrupted");
      assert.equal(observed.failpoint, input.failpoint);
      assert.ok(object(observed.lock));
      assert.equal(observed.lock.processId, observed.processId);
      assert.equal(observed.lock.operationId, input.operationId);
      assert.equal(observed.lock.stateDirectory, input.stateDirectory);
      completedExits.add(observed);
    }
    observations.push({ operationId: input.operationId, mode: input.mode, ...observed });
    return observed;
  };
  const reclaim = async (observation: Record<string, unknown>, directory = control) => {
    assert.ok(completedExits.has(observation), "Recovery requires the driver to observe this exact child's exit");
    assert.deepEqual(await file(join(directory, "writer.lock")), observation.lock, "The exited writer no longer owns this lock");
    await rm(join(directory, "writer.lock"));
    completedExits.delete(observation);
  };
  const refused = (observed: Record<string, unknown>, reason: string) => {
    assert.equal(observed.status, "refused"); assert.equal(observed.reason, reason);
  };
  const accepted = (observed: Record<string, unknown>, operationId: string, version: number, previous: number | null,
    publication: number, epoch: number, replayed = false, recovered = false) => {
    assert.equal(observed.status, "completed");
    assert.equal(observed.epoch, epoch); assert.equal(observed.publications, publication);
    assert.equal(observed.replayed, replayed); assert.equal(observed.recovered, recovered);
    assert.deepEqual(observed.receipt, { operationId, status: "accepted", publication,
      previousCheckpoint: checkpoint(previous), checkpoint: checkpoint(version) });
  };
  const metadata = async (directory: string, role: string): Promise<number> => {
    const value = await file(join(directory, "metadata", role + ".json"));
    assert.ok(object(value.signed) && typeof value.signed.version === "number");
    return value.signed.version;
  };
  const boundRecord = async (directory: string, epoch: number, version: number, publications: number) => {
    const content = await readFile(join(directory, "record.json"));
    const record = decode(content.toString("utf8"));
    const high = await file(join(control, "high-water.json"));
    assert.deepEqual(high, { authorityId: source.authorityId, bootstrapRootDigest: source.bootstrapRootDigest, epoch, recordDigest: sha256(content) });
    assert.equal(record.epoch, epoch); assert.equal(record.publications, publications);
    assert.deepEqual(record.checkpoint, checkpoint(version));
    assert.deepEqual(await readFile(join(directory, "metadata/root.json")), root);
    return record;
  };
  try {
    publish(1);
    assert.equal((await invoke({ operationId: "bootstrap", mode: "initialize", bootstrap: [...root] })).status, "initialized");
    accepted(await invoke({ operationId: "read-1" }), "read-1", 1, null, 1, 1);
    await boundRecord(state, 1, 1, 1);

    publish(2);
    const ready = join(owned, "writer-ready.json");
    const release = join(owned, "writer-release.json");
    const owner = invoke({ operationId: "read-2", hold: { ready, release } });
    await until(async () => { try { await readFile(ready); return true; } catch { return false; } });
    const ownerLock = (await file(ready)).lock;
    assert.deepEqual(await file(join(control, "writer.lock")), ownerLock);
    refused(await invoke({ operationId: "contender" }), "writer-busy");
    assert.deepEqual((await file(join(state, "record.json"))).checkpoint, checkpoint(1));
    await writeFile(release, "release");
    accepted(await owner, "read-2", 2, 1, 2, 2);
    await boundRecord(state, 2, 2, 2);

    publish(3);
    const publishedExit = await invoke({ operationId: "read-3", failpoint: "after-publication" }, true);
    await boundRecord(state, 3, 3, 3);
    await assert.rejects(reclaim({ ...publishedExit }), /exact child's exit/);
    const lockBytes = await readFile(join(control, "writer.lock"));
    assert.ok(object(publishedExit.lock));
    await writeFile(join(control, "writer.lock"), JSON.stringify({ ...publishedExit.lock, token: "different-owner" }));
    await assert.rejects(reclaim(publishedExit), /no longer owns this lock/);
    await writeFile(join(control, "writer.lock"), lockBytes);
    await reclaim(publishedExit);
    const record3 = await readFile(join(state, "record.json"));
    const requests3 = server.requests.length;
    accepted(await invoke({ operationId: "read-3" }), "read-3", 3, 2, 3, 3, true);
    assert.deepEqual(await readFile(join(state, "record.json")), record3);
    assert.equal(server.requests.length, requests3, "Original publication receipt replay is not a second catalog read/publication");

    publish(4);
    const beforeCache = await invoke({ operationId: "read-4", failpoint: "before-cache" }, true);
    assert.deepEqual(await readFile(join(state, "record.json")), record3);
    assert.equal(await metadata(state, "timestamp"), 3);
    assert.equal(server.requests.length, requests3);
    await reclaim(beforeCache);
    accepted(await invoke({ operationId: "read-4" }), "read-4", 4, 3, 4, 4);

    publish(5);
    const sealedExit = await invoke({ operationId: "read-5", failpoint: "after-seal" }, true);
    assert.deepEqual((await file(join(state, "record.json"))).checkpoint, checkpoint(4));
    assert.equal((await file(join(control, "high-water.json"))).epoch, 4);
    assert.equal((await file(join(control, "pending.json"))).stage, "sealed");
    assert.equal(await metadata(state, "timestamp"), 5);
    await reclaim(sealedExit);
    const targetName = (await readdir(join(state, "targets"))).at(0); assert.ok(targetName);
    const targetPath = join(state, "targets", targetName);
    const targetBytes = await readFile(targetPath);
    await writeFile(targetPath, Buffer.concat([Buffer.from([targetBytes.at(0)! ^ 1]), targetBytes.subarray(1)]));
    refused(await invoke({ operationId: "read-5" }), "inventory-mismatch");
    assert.deepEqual((await file(join(state, "record.json"))).checkpoint, checkpoint(4));
    await writeFile(targetPath, targetBytes); // Restore the exact driver-retained sealed bytes, never an older metadata version.
    const sealedReads = server.requests.length;
    accepted(await invoke({ operationId: "read-5" }), "read-5", 5, 4, 5, 5, false, true);
    assert.ok(server.requests.slice(sealedReads).includes("/metadata/timestamp.json"), "Sealed completion must actually reverify through the official reader");
    await boundRecord(state, 5, 5, 5);

    publish(6, 6, "authority.other");
    const rejected = await invoke({ operationId: "wrong-catalog-6" });
    assert.equal(rejected.status, "completed");
    assert.deepEqual(rejected.receipt, { operationId: "wrong-catalog-6", status: "refused", publication: 5,
      previousCheckpoint: checkpoint(5), checkpoint: checkpoint(5), reason: "wrong-authority" });
    await boundRecord(state, 6, 5, 5);
    assert.equal(await metadata(state, "timestamp"), 6, "Keep TUF's advanced high-water despite catalog rejection");
    publish(6, 7);
    accepted(await invoke({ operationId: "fixed-6" }), "fixed-6", 6, 5, 6, 7);

    const backup6 = join(owned, "backup-6");
    assert.equal((await invoke({ operationId: "backup-6", mode: "backup", backupDirectory: backup6 })).status, "backed-up");
    assert.deepEqual((await readdir(backup6)).sort(), ["inventory.json", "metadata", "record.json", "targets"]);
    const protected7 = await readFile(join(control, "high-water.json"));
    const restored = join(owned, "restored");
    const restoreReads = server.requests.length;
    accepted(await invoke({ operationId: "restore-current", mode: "restore", stateDirectory: restored, backupDirectory: backup6 }),
      "restore-current", 6, 6, 7, 8);
    const restoreRequests = server.requests.slice(restoreReads);
    assert.ok(restoreRequests.includes("/metadata/timestamp.json"), "A successful restore performs an actual official trust refresh, not just file copies");
    assert.notDeepEqual(await readFile(join(control, "high-water.json")), protected7);
    publish(7, 8);
    accepted(await invoke({ operationId: "read-7", stateDirectory: restored }), "read-7", 7, 6, 8, 9);
    await boundRecord(restored, 9, 7, 8);
    const backup7 = join(owned, "backup-7");
    assert.equal((await invoke({ operationId: "backup-7", mode: "backup", stateDirectory: restored, backupDirectory: backup7 })).status, "backed-up");
    const requestsBeforeRestoreControls = server.requests.length;
    const reusedDestination = join(owned, "reused-restore-id");
    refused(await invoke({ operationId: "read-7", mode: "restore", stateDirectory: reusedDestination, backupDirectory: backup7 }), "recovery-required");
    assert.deepEqual(await readdir(reusedDestination), [], "Reused restore IDs refuse before copying or reporting historical acceptance");
    refused(await invoke({ operationId: "restore-stale", mode: "restore", stateDirectory: join(owned, "stale"), backupDirectory: backup6 }), "backup-stale");
    refused(await invoke({ operationId: "lost-custody" }), "recovery-required");
    refused(await invoke({ operationId: "missing-high-water", mode: "restore", stateDirectory: join(owned, "no-water-state"),
      controlDirectory: join(owned, "no-water-control"), backupDirectory: backup7 }), "recovery-required");
    for (const mutation of ["foreign-authority", "foreign-bootstrap", "missing-file", "modified-file", "extra-file"] as const) {
      const damaged = join(owned, "backup-" + mutation);
      await cp(backup7, damaged, { recursive: true, errorOnExist: true });
      if (mutation === "foreign-authority" || mutation === "foreign-bootstrap") {
        const original = await file(join(damaged, "record.json"));
        await writeFile(join(damaged, "record.json"), JSON.stringify(mutation === "foreign-authority"
          ? { ...original, authorityId: "authority.other" } : { ...original, bootstrapRootDigest: "sha256:" + "f".repeat(64) }));
      } else if (mutation === "missing-file") await rm(join(damaged, "metadata/snapshot.json"));
      else if (mutation === "modified-file") await writeFile(join(damaged, "metadata/snapshot.json"), "{}");
      else await writeFile(join(damaged, "unexpected.json"), "{}");
      refused(await invoke({ operationId: mutation, mode: "restore", stateDirectory: join(owned, "restore-" + mutation), backupDirectory: damaged }),
        mutation === "foreign-authority" || mutation === "foreign-bootstrap" ? "wrong-custody" : "inventory-mismatch");
    }
    assert.equal(server.requests.length, requestsBeforeRestoreControls, "Invalid custody cannot reach a fresh trust read or auto-bootstrap");
    await boundRecord(restored, 9, 7, 8);

    const partialState = join(owned, "partial-bootstrap-state");
    const partialControl = join(owned, "partial-bootstrap-control");
    const partial = { stateDirectory: partialState, controlDirectory: partialControl };
    const bootstrapExit = await invoke({ ...partial, operationId: "partial-bootstrap", mode: "initialize", bootstrap: [...root], failpoint: "partial-bootstrap" }, true);
    await reclaim(bootstrapExit, partialControl);
    assert.deepEqual(await readFile(join(partialState, "metadata/root.json")), root);
    refused(await invoke({ ...partial, operationId: "bootstrap-again", mode: "initialize", bootstrap: [...root] }), "recovery-required");
    refused(await invoke({ ...partial, operationId: "partial-read" }), "recovery-required");

    const unsealedState = join(owned, "unsealed-state");
    const unsealedControl = join(owned, "unsealed-control");
    const unsealed = { stateDirectory: unsealedState, controlDirectory: unsealedControl };
    assert.equal((await invoke({ ...unsealed, operationId: "unsealed-bootstrap", mode: "initialize", bootstrap: [...root] })).status, "initialized");
    accepted(await invoke({ ...unsealed, operationId: "unsealed-prior" }), "unsealed-prior", 7, null, 1, 1);
    publish(8, 9);
    const heldPath = "/metadata/9.snapshot.json";
    const paused = join(owned, "refresh-paused.json");
    server.pause(heldPath);
    const refreshing = invoke({ ...unsealed, operationId: "unsealed-refresh", failpoint: "unsealed-refresh",
      expectedTimestampVersion: 9, refreshPauseWitness: paused }, true);
    await until(async () => server.requests.includes(heldPath));
    await writeFile(paused, "The repository received and held the real snapshot request");
    const refreshExit = await refreshing;
    server.resume(heldPath);
    await reclaim(refreshExit, unsealedControl);
    assert.equal(await metadata(unsealedState, "timestamp"), 9);
    assert.deepEqual((await file(join(unsealedState, "record.json"))).checkpoint, checkpoint(7));
    assert.equal((await file(join(unsealedControl, "high-water.json"))).epoch, 1);
    assert.equal((await file(join(unsealedControl, "pending.json"))).stage, "refreshing");
    const requestsBeforeUnsealed = server.requests.length;
    refused(await invoke({ ...unsealed, operationId: "unsealed-refresh" }), "recovery-required");
    refused(await invoke({ ...unsealed, operationId: "unsealed-restore", mode: "restore",
      stateDirectory: join(owned, "unsealed-restore"), backupDirectory: backup7 }), "recovery-required");
    await writeFile(join(unsealedState, "metadata/snapshot.json"), "partial");
    refused(await invoke({ ...unsealed, operationId: "corrupt-unsealed" }), "recovery-required");
    assert.equal(server.requests.length, requestsBeforeUnsealed);
    assert.equal(await metadata(unsealedState, "timestamp"), 9, "Unknown custody cannot fall back to the earlier trusted cache");
    return { profile: "serialized-test-host-custody", processInterruptionOnly: true, powerLossQualified: false,
      independentHighWaterOutsideBackup: true, source: source.authorityId, finalAcceptedCheckpoint: checkpoint(7),
      finalAcceptedPublications: 8, restoreRequests, unknownRefreshTimestamp: 9, unsealedSnapshotRequested: server.requests.includes(heldPath), observations };
  } finally { await server.close(); }
}
