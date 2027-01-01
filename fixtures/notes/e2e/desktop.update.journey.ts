import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { desktopsClosed, openDesktop } from "./desktop-harness.ts";
import { installNotes, type Installation } from "./install.ts";

let installed: Installation | undefined;
before(async () => { installed = await installNotes({ desktop: true }); });
after(async () => {
  assert.ok(desktopsClosed(), "retain packages while a desktop owner remains unresolved");
  await installed?.dispose();
});

test("an installed Notes window reviews and updates an actual packed plugin through its original reference", async () => {
  assert.ok(installed?.desktop !== undefined);
  const before = installed.extra.find(plugin => plugin.id === "dave/sender" && plugin.manifest.version === "1.0.0");
  const after = installed.extra.find(plugin => plugin.id === "dave/sender" && plugin.manifest.version === "2.0.0");
  assert.ok(before !== undefined && after !== undefined);
  const data = await mkdtemp(join(tmpdir(), "ef-notes-reviewed-update-"));
  let complete = false;
  try {
    const desktop = await openDesktop(installed.app, data);
    try {
      const page = desktop.window;
      await page.getByRole("tab", { name: "Plugins", exact: true }).click();
      const management = page.getByRole("region", { name: "Install plugin", exact: true });
      const preview = management.getByRole("article", { name: "Installation preview", exact: true });
      await management.getByLabel("Package file source", { exact: true }).fill("file:" + before.archive);
      await management.getByRole("button", { name: "Preview package", exact: true }).click();
      await preview.getByText("Digest: " + before.digest, { exact: true }).waitFor();
      await preview.getByRole("button", { name: "Install fresh", exact: true }).click();
      await management.getByRole("status").filter({ hasText: "Installation: selected" }).waitFor();
      const plugin = page.getByRole("listitem", { name: "dave/sender", exact: true });
      await plugin.getByText("dave/sender 1.0.0: running", { exact: true }).waitFor();
      await desktop.reconnect();
      assert.equal(await preview.count(), 0, "reconnect cannot restore the old install review");
      assert.equal(await management.getByRole("button", { name: "Preview package", exact: true }).isDisabled(), true);
      await management.getByRole("button", { name: "Check installation status", exact: true }).click();
      await management.getByRole("status").filter({ hasText: "Installation: selected" }).waitFor();
      assert.equal(await management.getByRole("button", { name: "Preview package", exact: true }).isEnabled(), true);
      await management.getByLabel("Package file source", { exact: true }).fill("file:" + after.archive);
      await management.getByRole("button", { name: "Preview package", exact: true }).click();
      await preview.getByText("Digest: " + after.digest, { exact: true }).waitFor();
      await preview.getByRole("region", { name: "Update review", exact: true }).getByRole("heading", { name: "Update from 1.0.0", exact: true }).waitFor();
      assert.equal(await preview.getByRole("button", { name: "Install fresh", exact: true }).count(), 0);
      await preview.getByText("These are requests, not grants or trust. Optional missing capabilities remain unavailable.", { exact: true }).waitFor();
      await preview.getByRole("button", { name: "Update plugin", exact: true }).click();
      await management.getByRole("status").filter({ hasText: "Update: selected" }).waitFor();
      await plugin.getByText("dave/sender 2.0.0: running", { exact: true }).waitFor();
      await management.getByRole("button", { name: "Check update status", exact: true }).click();
      await management.getByRole("status").filter({ hasText: "Update: selected" }).waitFor();
      await desktop.reconnect();
      assert.equal(await management.getByRole("button", { name: "Preview package", exact: true }).isDisabled(), true);
      await management.getByRole("button", { name: "Check update status", exact: true }).click();
      await management.getByRole("status").filter({ hasText: "Update: selected" }).waitFor();
      assert.equal(await preview.count(), 0, "reconnect must not recreate or resubmit the review");
      await plugin.getByText("dave/sender 2.0.0: running", { exact: true }).waitFor();
    } finally { await desktop.close(); }
    complete = true;
  } finally {
    if (complete && desktopsClosed()) await rm(data, { recursive: true });
    else process.stderr.write(`Retained reviewed update evidence: ${data}\n`);
  }
});
