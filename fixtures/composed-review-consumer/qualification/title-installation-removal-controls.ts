import assert from "node:assert/strict";
import { mkdir, readFile, rename, symlink, unlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { installSyntheticTitleFiles, inspectSyntheticTitleFiles, requestSyntheticTitleRemoval, recoverSyntheticTitleRemoval } from "./title-installation-removal.js";

/** Actual filesystem fault controls; intentional unresolved debts remain in private diagnostics. */
export async function assertSyntheticTitleRemovalControls(root: string) {
  await mkdir(root, { mode: 0o700 });
  const neighbor = { installation: "TEST/neighbor", domainId: "TEST/neighbor" };
  const neighborFiles = await installSyntheticTitleFiles(root, neighbor);
  const neighborBefore = await inspectSyntheticTitleFiles(root, neighbor);
  const results: unknown[] = [];
  const partial = { installation: "TEST/partial-install", domainId: "TEST/partial-install" };
  const injected = new Error("TEST installation failure after first owned file");
  await assert.rejects(installSyntheticTitleFiles(root, partial, { afterFirstFile: async () => { throw injected; } }), cause => cause === injected);
  await assert.rejects(inspectSyntheticTitleFiles(root, partial), { code: "ENOENT" });
  await installSyntheticTitleFiles(root, partial);
  await inspectSyntheticTitleFiles(root, partial);
  results.push({ fault: "partial-install", boundedRollback: true, exactIdentityRetry: true });
  const concurrent = { installation: "TEST/concurrent-install", domainId: "TEST/concurrent-install" };
  const expectedIdentity = { ...concurrent };
  let entered!: () => void; let release!: () => void;
  const ready = new Promise<void>(resolve => { entered = resolve; });
  const held = new Promise<void>(resolve => { release = resolve; });
  const first = installSyntheticTitleFiles(root, concurrent, { afterFirstFile: async () => { entered(); await held; } });
  try {
    await ready;
    concurrent.installation = "TEST/changed-during-install";
    concurrent.domainId = "TEST/changed-during-install";
    await assert.rejects(installSyntheticTitleFiles(root, expectedIdentity), /removal.concurrent-writer/u);
  } finally { release(); }
  await first;
  await inspectSyntheticTitleFiles(root, expectedIdentity);
  await assert.rejects(inspectSyntheticTitleFiles(root, concurrent), { code: "ENOENT" });
  results.push({ fault: "concurrent-owned-writer", refused: true, firstInstallationPreserved: true, identityCaptured: true });
  for (const fault of ["enabled", "changed-bytes", "missing-file", "replaced-inode", "directory-alias"] as const) {
    const value = { installation: "TEST/" + fault, domainId: "TEST/" + fault };
    const installed = await installSyntheticTitleFiles(root, value);
    await requestSyntheticTitleRemoval(root, value);
    const payload = await readFile(join(installed.directory, "payload.bin"));
    if (fault === "changed-bytes") await writeFile(join(installed.directory, "settings.json"), "CHANGED");
    if (fault === "missing-file") await unlink(join(installed.directory, "settings.json"));
    if (fault === "replaced-inode") {
      const bytes = await readFile(join(installed.directory, "settings.json"));
      await rename(join(installed.directory, "settings.json"), join(root, "retained-original-settings.json"));
      await writeFile(join(installed.directory, "settings.json"), bytes, { flag: "wx", mode: 0o600 });
    }
    if (fault === "directory-alias") {
      await rename(installed.directory, installed.directory + ".retained");
      await symlink(neighborFiles.directory, installed.directory);
    }
    const expected = { enabled: "removal.enabled-ingress", "changed-bytes": "removal.changed-file-debt",
      "missing-file": "removal.unrequested-missing-file", "replaced-inode": "removal.changed-file-identity", "directory-alias": "removal.ownership-debt" }[fault];
    await assert.rejects(recoverSyntheticTitleRemoval(root, value, fault !== "enabled"),
      (cause: unknown) => cause instanceof Error && "code" in cause && cause.code === "ERR_ASSERTION" && cause.message.startsWith(expected));
    assert.equal(JSON.parse(await readFile(installed.obligationPath, "utf8")).complete, false);
    assert.deepEqual(await inspectSyntheticTitleFiles(root, neighbor), neighborBefore);
    if (fault !== "directory-alias") assert.deepEqual(await readFile(join(installed.directory, "payload.bin")), payload,
      "Custody refusal must precede even the first allowed-file deletion");
    results.push({ fault, refusal: expected, debtRetained: true, neighborUnchanged: true });
  }
  return results;
}
