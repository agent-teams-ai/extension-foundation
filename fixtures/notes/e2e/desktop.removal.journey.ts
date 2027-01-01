import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { desktopsClosed, openDesktop } from "./desktop-harness.ts";
import { installNotes, type Installation } from "./install.ts";

let installed: Installation | undefined;
before(async () => { installed = await installNotes({ desktop: true }); });
after(async () => { assert.ok(desktopsClosed()); await installed?.dispose(); });

for (const choice of ["keep", "delete"] as const) test(`reviewed removal uses ${choice} explicitly and recovers the original receipt after reconnect`, async () => {
  assert.ok(installed?.desktop !== undefined);
  const plugin = installed.extra.find(item => item.id === "dave/sender" && item.manifest.version === "1.0.0");
  assert.ok(plugin !== undefined);
  const data = await mkdtemp(join(tmpdir(), "ef-notes-removal-"));
  let complete = false;
  try {
    const desktop = await openDesktop(installed.app, data);
    try {
      const page = desktop.window;
      await page.getByRole("tab", { name: "Plugins", exact: true }).click();
      const install = page.getByRole("region", { name: "Install plugin", exact: true });
      await install.getByLabel("Package file source", { exact: true }).fill("file:" + plugin.archive);
      await install.getByRole("button", { name: "Preview package", exact: true }).click();
      const installPreview = install.getByRole("article", { name: "Installation preview", exact: true });
      await installPreview.getByText("Digest: " + plugin.digest, { exact: true }).waitFor();
      await installPreview.getByRole("button", { name: "Install fresh", exact: true }).click();
      await install.getByRole("status").filter({ hasText: "Installation: selected" }).waitFor();
      const removal = page.getByRole("region", { name: "Remove plugin", exact: true });
      const target = removal.getByLabel("Plugin to remove", { exact: true });
      await target.waitFor();
      await target.getByRole("option", { name: "dave/sender", exact: true }).waitFor({ state: "attached" });
      await target.selectOption("dave/sender");
      await removal.getByRole("button", { name: "Review removal", exact: true }).click();
      const review = removal.getByRole("article", { name: "Removal preview", exact: true });
      await review.getByRole("heading", { name: "dave/sender 1.0.0", exact: true }).waitFor();
      const keep = review.getByRole("radio", { name: "Keep data and settings", exact: true });
      const destroy = review.getByRole("radio", { name: "Delete current data and settings", exact: true });
      assert.equal(await keep.isChecked(), true);
      assert.equal(await destroy.isChecked(), false);
      if (choice === "delete") await destroy.check();
      await review.getByRole("button", { name: choice === "keep" ? "Remove and keep data" : "Remove and delete data", exact: true }).click();
      await removal.getByRole("status").filter({ hasText: "Removal: removed; canonical removal recorded; physical and data cleanup are not established" }).waitFor();
      await page.getByRole("region", { name: "Plugins", exact: true }).getByText("No plugins installed", { exact: true }).waitFor();
      await desktop.reconnect();
      await removal.getByRole("button", { name: "Check removal status", exact: true }).click();
      await removal.getByRole("status").filter({ hasText: "Removal: removed" }).waitFor();
      assert.equal(await review.count(), 0, "reconnect must not replay removal or reconstruct its review");
      if (choice === "keep") {
        const previewButton = install.getByRole("button", { name: "Preview package", exact: true });
        assert.equal(await previewButton.isDisabled(), true, "the earlier installation must be rechecked after reconnect");
        await install.getByRole("button", { name: "Check installation status", exact: true }).click();
        await install.getByRole("status").filter({ hasText: "Installation: selected" }).waitFor();
        assert.equal(await previewButton.isEnabled(), true);
        await install.getByLabel("Package file source", { exact: true }).fill("file:" + plugin.archive);
        await install.getByRole("button", { name: "Preview package", exact: true }).click();
        await installPreview.getByText("Digest: " + plugin.digest, { exact: true }).waitFor();
        await installPreview.getByRole("region", { name: "Reuse kept data", exact: true })
          .getByRole("heading", { name: "Reuse kept version 1.0.0", exact: true }).waitFor();
        assert.equal(await installPreview.getByRole("button", { name: "Install fresh", exact: true }).count(), 0);
        await installPreview.getByRole("button", { name: "Reuse kept data", exact: true }).click();
        await install.getByRole("status").filter({ hasText: "Installation: selected" }).waitFor();
        await page.getByRole("listitem", { name: "dave/sender", exact: true })
          .getByText("dave/sender 1.0.0: running", { exact: true }).waitFor();
        await desktop.reconnect();
        await install.getByRole("button", { name: "Check installation status", exact: true }).click();
        await install.getByRole("status").filter({ hasText: "Installation: selected" }).waitFor();
        assert.equal(await installPreview.count(), 0, "reuse must not be replayed after fresh authentication");
      }
    } finally { await desktop.close(); }
    complete = true;
  } finally {
    if (complete && desktopsClosed()) await rm(data, { recursive: true });
    else process.stderr.write(`Retained reviewed removal evidence: ${data}\n`);
  }
});
