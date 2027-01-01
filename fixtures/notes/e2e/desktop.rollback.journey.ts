import assert from "node:assert/strict";
import { copyFile, mkdtemp, rm, unlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { desktopsClosed, openDesktop } from "./desktop-harness.ts";
import { installNotes, type Installation } from "./install.ts";

let installed: Installation | undefined;
before(async () => { installed = await installNotes({ desktop: true }); });
after(async () => { assert.ok(desktopsClosed()); await installed?.dispose(); });

for (const choice of ["keep", "before-update"] as const) test(`offline retained rollback requires the explicit ${choice} choice and does not replay after reconnect`, async () => {
  assert.ok(installed?.desktop !== undefined);
  const previous = installed.extra.find(plugin => plugin.id === "dave/sender" && plugin.manifest.version === "1.0.0");
  const next = installed.desktop.plugins.find(plugin => plugin.id === "dave/sender" && plugin.manifest.version === "3.0.0");
  assert.ok(previous !== undefined && next !== undefined);
  const data = await mkdtemp(join(tmpdir(), "ef-notes-retained-rollback-"));
  const oldSource = join(data, "old-package.tgz"), newSource = join(data, "new-package.tgz");
  await copyFile(previous.archive, oldSource); await copyFile(next.archive, newSource);
  let complete = false;
  try {
    const desktop = await openDesktop(installed.app, data);
    try {
      const page = desktop.window;
      await page.getByRole("tab", { name: "Plugins", exact: true }).click();
      const install = page.getByRole("region", { name: "Install plugin", exact: true });
      const installPreview = install.getByRole("article", { name: "Installation preview", exact: true });
      await install.getByLabel("Package file source", { exact: true }).fill("file:" + oldSource);
      await install.getByRole("button", { name: "Preview package", exact: true }).click();
      await installPreview.getByText("Digest: " + previous.digest, { exact: true }).waitFor();
      await installPreview.getByRole("button", { name: "Install fresh", exact: true }).click();
      await install.getByRole("status").filter({ hasText: "Installation: selected" }).waitFor();
      await install.getByLabel("Package file source", { exact: true }).fill("file:" + newSource);
      await install.getByRole("button", { name: "Preview package", exact: true }).click();
      await installPreview.getByText("Digest: " + next.digest, { exact: true }).waitFor();
      await installPreview.getByText("Data set: copy", { exact: true }).waitFor();
      await installPreview.getByRole("button", { name: "Update plugin", exact: true }).click();
      await install.getByRole("status").filter({ hasText: "Update: selected" }).waitFor();
      const plugin = page.getByRole("listitem", { name: "dave/sender", exact: true });
      await plugin.getByText("dave/sender 3.0.0: running", { exact: true }).waitFor();
      // The recorded sources no longer exist. Only the real Host's retained
      // artifact and canonical previous data can satisfy this review and submit.
      await unlink(oldSource); await unlink(newSource);
      const rollback = page.getByRole("region", { name: "Rollback plugin", exact: true });
      await rollback.getByLabel("Plugin to roll back", { exact: true }).selectOption("dave/sender");
      await rollback.getByRole("button", { name: "Review rollback", exact: true }).click();
      const preview = rollback.getByRole("article", { name: "Rollback preview", exact: true });
      await preview.getByRole("heading", { name: "Rollback 3.0.0 to 1.0.0", exact: true }).waitFor();
      await preview.getByText("Retained artifact: " + previous.digest, { exact: true }).waitFor();
      const keep = preview.getByRole("radio", { name: "Keep current edits", exact: true });
      const restore = preview.getByRole("radio", { name: "Restore before update", exact: true });
      assert.equal(await keep.isChecked(), false); assert.equal(await restore.isChecked(), false);
      assert.equal(await preview.getByRole("button", { name: "Confirm rollback", exact: true }).isDisabled(), true);
      await (choice === "keep" ? keep : restore).check();
      await preview.getByRole("button", { name: "Confirm rollback", exact: true }).click();
      await rollback.getByRole("status").filter({ hasText: "Rollback: selected" }).waitFor();
      await plugin.getByText("dave/sender 1.0.0: running", { exact: true }).waitFor();
      await desktop.reconnect();
      await rollback.getByRole("button", { name: "Check rollback status", exact: true }).click();
      await rollback.getByRole("status").filter({ hasText: "Rollback: selected" }).waitFor();
      assert.equal(await preview.count(), 0);
      await plugin.getByText("dave/sender 1.0.0: running", { exact: true }).waitFor();
    } finally { await desktop.close(); }
    complete = true;
  } finally {
    if (complete && desktopsClosed()) await rm(data, { recursive: true });
    else process.stderr.write(`Retained offline rollback evidence: ${data}\n`);
  }
});
