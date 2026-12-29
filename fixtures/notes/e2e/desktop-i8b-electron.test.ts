import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { allowCreate, installDesk } from "./desktop-desk.ts";
import { desktopsClosed, openDesktop } from "./desktop-harness.ts";
import { installNotes } from "./install.ts";

test("installed Desk view acts, is revoked, and reopens through the ordinary Electron path", async () => {
  const installed = await installNotes({ desktop: true, i8b: true, electronI8b: true });
  const data = await mkdtemp(join(tmpdir(), "ef-notes-electron-i8b-"));
  let complete = false;
  try {
    const desk = installed.desktop?.plugins.find(plugin => plugin.id === "hana/desk");
    assert.ok(desk !== undefined);
    const desktop = await openDesktop(installed.app, data);
    try {
      const page = desktop.window;
      await installDesk(page, desk.archive, desk.digest);
      const contribution = page.getByRole("region", { name: "Desk contribution", exact: true });
      const create = contribution.getByRole("button", { name: "Create Desk note", exact: true });
      await create.waitFor();
      const old = await create.elementHandle();
      assert.ok(old !== null);
      await create.click(); await allowCreate(page); await create.click();
      const notes = page.getByRole("region", { name: "Note list", exact: true });
      await notes.getByRole("button", { name: "Desk note", exact: true }).waitFor();
      assert.equal(await notes.getByRole("button").count(), 1);
      await page.getByRole("tab", { name: "Plugins", exact: true }).click();
      const plugin = page.getByRole("listitem", { name: "hana/desk", exact: true });
      await plugin.getByRole("button", { name: "Disable", exact: true }).click();
      await plugin.getByRole("button", { name: "Enable", exact: true }).waitFor();
      await page.getByRole("tab", { name: "Notes", exact: true }).click();
      await contribution.waitFor({ state: "detached" });
      await old.evaluate(node => { node.dispatchEvent(new MouseEvent("click", { bubbles: true })); });
      assert.equal(await notes.getByRole("button").count(), 1);
      await page.getByRole("tab", { name: "Plugins", exact: true }).click();
      await plugin.getByRole("button", { name: "Enable", exact: true }).click();
      await plugin.getByRole("button", { name: "Disable", exact: true }).waitFor();
      await page.getByRole("tab", { name: "Notes", exact: true }).click();
      await contribution.getByRole("button", { name: "Create Desk note", exact: true }).waitFor();
    } finally { await desktop.close(); }
    complete = true;
  } finally {
    if (complete && desktopsClosed()) { await installed.dispose(); await rm(data, { recursive: true }); }
    else process.stderr.write(`Retained Notes I8b evidence: ${data}\n`);
  }
});
