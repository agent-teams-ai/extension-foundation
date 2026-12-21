import assert from "node:assert/strict";
import { lstat, mkdtemp, readFile, readdir, readlink, realpath, rm, rmdir, symlink, unlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { runFile } from "../../../tests/qualification/artifact/native-tools.ts";
import { installSyntheticTitleFiles, inspectSyntheticTitleFiles, recoverSyntheticTitleRemoval,
  requestSyntheticTitleRemoval, type SyntheticTitleRemovalObligation } from "./title-installation-removal.ts";

const posixOnly = { skip: process.platform === "win32" ? "TEST removal requires POSIX uid, mode, signals and filesystem custody" : false };

test("Windows refuses the unsupported TEST filesystem profile before creating files", { skip: process.platform !== "win32" }, async () => {
  const root = await realpath(await mkdtemp(join(tmpdir(), "title-removal-unsupported-")));
  try {
    const value = { installation: "TEST/windows", domainId: "TEST/windows" };
    await assert.rejects(installSyntheticTitleFiles(root, value), /removal.untrusted-root/u);
    await assert.rejects(recoverSyntheticTitleRemoval(root, value, true), /removal.untrusted-root/u);
    assert.deepEqual(await readdir(root), []);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("recovery after a second SIGKILL does not rewrite committed directory intent", posixOnly, async () => {
  const root = await realpath(await mkdtemp(join(tmpdir(), "title-removal-repeat-crash-")));
  try {
    const value = { installation: "TEST/crash", domainId: "TEST/crash" };
    const neighbor = { installation: "TEST/neighbor", domainId: "TEST/neighbor" };
    await installSyntheticTitleFiles(root, neighbor);
    const before = await inspectSyntheticTitleFiles(root, neighbor);
    const installed = await installSyntheticTitleFiles(root, value);
    await requestSyntheticTitleRemoval(root, value);
    const worker = fileURLToPath(new URL("./title-removal-crash-worker.ts", import.meta.url));
    const killed = (cause: unknown) => cause instanceof Error && "signal" in cause && cause.signal === "SIGKILL";
    await assert.rejects(runFile(process.execPath, [worker, root, "directory"]), killed);
    const current = JSON.parse(await readFile(installed.obligationPath, "utf8")) as SyntheticTitleRemovalObligation;
    assert.equal(current.directoryRemovalRequested, true);
    assert.equal(current.complete, false);
    // Older code could have staged the identical directory intent again.
    await writeFile(installed.obligationPath + ".next", JSON.stringify(current), { flag: "wx", mode: 0o600 });
    await assert.rejects(runFile(process.execPath, [worker, root, "1"]), killed);
    const staged = JSON.parse(await readFile(installed.obligationPath + ".next", "utf8")) as SyntheticTitleRemovalObligation;
    assert.equal(staged.complete, true);
    await assert.rejects(inspectSyntheticTitleFiles(root, value), { code: "ENOENT" });
    assert.equal((await recoverSyntheticTitleRemoval(root, value, true)).complete, true);
    assert.deepEqual(await inspectSyntheticTitleFiles(root, neighbor), before);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("SIGKILL after fsynced staging preserves neighbor and replays committed removal", posixOnly, async () => {
  for (let cut = 1; cut <= 6; cut++) {
    const root = await realpath(await mkdtemp(join(tmpdir(), "title-removal-crash-")));
    try {
      const neighbor = { installation: "TEST/neighbor", domainId: "TEST/neighbor" };
      const value = { installation: "TEST/crash", domainId: "TEST/crash" };
      await installSyntheticTitleFiles(root, neighbor);
      const neighborBefore = await inspectSyntheticTitleFiles(root, neighbor);
      const installed = await installSyntheticTitleFiles(root, value);
      await requestSyntheticTitleRemoval(root, value);
      const worker = fileURLToPath(new URL("./title-removal-crash-worker.ts", import.meta.url));
      await assert.rejects(runFile(process.execPath, [worker, root, String(cut)]),
        (cause: unknown) => cause instanceof Error && "signal" in cause && cause.signal === "SIGKILL");
      // The actual worker has died after create+file fsync, before rename.
      assert.ok(JSON.parse(await readFile(installed.obligationPath + ".next", "utf8")));
      await assert.rejects(recoverSyntheticTitleRemoval(root, value, false), /removal.enabled-ingress/u);
      assert.deepEqual(await inspectSyntheticTitleFiles(root, neighbor), neighborBefore);
      assert.equal((await recoverSyntheticTitleRemoval(root, value, true)).complete, true);
      await assert.rejects(inspectSyntheticTitleFiles(root, value), { code: "ENOENT" });
      await assert.rejects(readFile(installed.obligationPath + ".next"), { code: "ENOENT" });
      // Repeated recovery is idempotent even for a stage left by the older
      // implementation's redundant completed-record write.
      const completedBytes = await readFile(installed.obligationPath);
      await writeFile(installed.obligationPath + ".next", completedBytes, { flag: "wx", mode: 0o600 });
      assert.equal((await recoverSyntheticTitleRemoval(root, value, true)).complete, true);
      await assert.rejects(readFile(installed.obligationPath + ".next"), { code: "ENOENT" });
      assert.equal((await readFile(installed.obligationPath)).toString(), completedBytes.toString());
      assert.deepEqual(await inspectSyntheticTitleFiles(root, neighbor), neighborBefore);
    } finally { await rm(root, { recursive: true, force: true }); }
  }
});

test("interrupted complete stage replays only the committed TEST removal", posixOnly, async () => {
  const root = await realpath(await mkdtemp(join(tmpdir(), "title-removal-stage-")));
  try {
    const neighbor = { installation: "TEST/neighbor", domainId: "TEST/neighbor" };
    await installSyntheticTitleFiles(root, neighbor);
    const before = await inspectSyntheticTitleFiles(root, neighbor);
    for (const cut of ["request", "removed", "directory", "complete"] as const) {
      const value = { installation: `TEST/${cut}`, domainId: `TEST/${cut}` };
      const installed = await installSyntheticTitleFiles(root, value);
      const obligation = await requestSyntheticTitleRemoval(root, value);
      let current: SyntheticTitleRemovalObligation = obligation;
      if (cut !== "request") {
        current = { ...current, files: { ...current.files, "payload.bin": "remove-requested" } };
        await unlink(join(installed.directory, "payload.bin"));
      }
      if (cut === "directory" || cut === "complete") {
        await unlink(join(installed.directory, "settings.json"));
        current = { ...current, files: { "payload.bin": "removed", "settings.json": "removed" } };
      }
      if (cut === "complete") { current = { ...current, directoryRemovalRequested: true }; await rmdir(installed.directory); }
      const staged = cut === "request" ? { ...current, files: { ...current.files, "payload.bin": "remove-requested" } } :
        cut === "removed" ? { ...current, files: { ...current.files, "payload.bin": "removed" } } :
        cut === "directory" ? { ...current, directoryRemovalRequested: true } : { ...current, complete: true };
      await writeFile(installed.obligationPath, JSON.stringify(current));
      await writeFile(installed.obligationPath + ".next", JSON.stringify(staged), { flag: "wx", mode: 0o600 });
      const result = await recoverSyntheticTitleRemoval(root, value, true);
      assert.equal(result.complete, true);
      await assert.rejects(inspectSyntheticTitleFiles(root, value), { code: "ENOENT" });
      await assert.rejects(readFile(installed.obligationPath + ".next"), { code: "ENOENT" });
      assert.deepEqual(await inspectSyntheticTitleFiles(root, neighbor), before);
    }
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("invalid, substituted or unauthorized stages retain custody without deletion", posixOnly, async () => {
  const root = await realpath(await mkdtemp(join(tmpdir(), "title-removal-refusal-")));
  try {
    for (const fault of ["partial", "oversize", "wrong-step", "alias", "enabled"] as const) {
      const value = { installation: `TEST/${fault}`, domainId: `TEST/${fault}` };
      const installed = await installSyntheticTitleFiles(root, value);
      const obligation = await requestSyntheticTitleRemoval(root, value);
      const staged = installed.obligationPath + ".next";
      if (fault === "alias") await symlink(installed.obligationPath, staged);
      else await writeFile(staged, fault === "partial" ? "{" : fault === "oversize" ? " ".repeat(32_768) : JSON.stringify(fault === "wrong-step"
        ? { ...obligation, complete: true } : { ...obligation, files: { ...obligation.files, "payload.bin": "remove-requested" } }), { flag: "wx", mode: 0o600 });
      const beforeStage = await lstat(staged, { bigint: true });
      const beforeContent = beforeStage.isSymbolicLink() ? await readlink(staged) : await readFile(staged, "utf8");
      await assert.rejects(recoverSyntheticTitleRemoval(root, value, fault !== "enabled"), fault === "enabled" ? /removal.enabled-ingress/u :
        fault === "alias" ? /removal.ownership-debt/u : /removal.invalid-stage-debt/u);
      const afterStage = await lstat(staged, { bigint: true });
      assert.deepEqual({ dev: afterStage.dev, ino: afterStage.ino, mode: afterStage.mode },
        { dev: beforeStage.dev, ino: beforeStage.ino, mode: beforeStage.mode });
      assert.equal(afterStage.isSymbolicLink() ? await readlink(staged) : await readFile(staged, "utf8"), beforeContent);
      await inspectSyntheticTitleFiles(root, value);
      assert.equal(JSON.parse(await readFile(installed.obligationPath, "utf8")).complete, false);
    }
  } finally { await rm(root, { recursive: true, force: true }); }
});
