import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { allowCreate, installDesk, notifyDesk, submitPalette } from "./desktop-desk.ts";
import { conversation, request, result } from "./process.ts";
import { desktopsClosed, openDesktop } from "./desktop-harness.ts";
import { installNotes, type Installation } from "./install.ts";

let installed: Installation | undefined;
before(async () => { installed = await installNotes({ desktop: true }); });
after(async () => {
  assert.ok(desktopsClosed(), "retain the installed application while desktop cleanup is unresolved");
  await installed?.dispose();
});

test("an installed sandboxed Notes window works without executing any plugin", async () => {
  assert.ok(installed !== undefined && installed.desktop !== undefined);
  const data = await mkdtemp(join(tmpdir(), "ef-notes-desktop-empty-"));
  let complete = false;
  try {
    const desktop = await openDesktop(installed.app, data);
    try {
      const page = desktop.window;
      await page.getByRole("heading", { name: "Notes", exact: true }).waitFor();
      await page.getByRole("tab", { name: "Plugins", exact: true }).click();
      await page.getByRole("region", { name: "Plugins", exact: true }).getByText("No plugins installed", { exact: true }).waitFor();
      assert.equal(await page.getByRole("button", { name: "Disable", exact: true }).count(), 0);
      await page.getByRole("tab", { name: "Needs your decision", exact: true }).click();
      await page.getByRole("region", { name: "Needs your decision", exact: true }).getByText("No pending questions", { exact: true }).waitFor();
    } finally { await desktop.close(); }
    // Reopen the same durable area through a fresh real Node Host, never a second writer.
    const reopened = await openDesktop(installed.app, data);
    try {
      await reopened.window.getByRole("tab", { name: "Plugins", exact: true }).click();
      await reopened.window.getByRole("region", { name: "Plugins", exact: true })
        .getByText("No plugins installed", { exact: true }).waitFor();
    } finally { await reopened.close(); }
    complete = true;
  } finally {
    // Retain failure evidence and any unresolved live owner instead of deleting its data.
    if (complete && desktopsClosed()) await rm(data, { recursive: true });
    else process.stderr.write(`Retained Notes desktop evidence: ${data}\n`);
  }
});

test("installed Desk asks before writing, shares confirmed effects and reconnects without replay", async () => {
  assert.ok(installed?.desktop !== undefined);
  const hana = installed.desktop.plugins.find(plugin => plugin.id === "hana/desk");
  assert.ok(hana !== undefined);
  const data = await mkdtemp(join(tmpdir(), "ef-notes-desktop-desk-"));
  let complete = false;
  try {
    const desktop = await openDesktop(installed.app, data);
    try {
      const page = desktop.window;
      await installDesk(page, hana.archive, hana.digest);
      const notes = page.getByRole("region", { name: "Note list", exact: true });
      await notes.getByText("No notes yet", { exact: true }).waitFor();
      const panel = page.getByRole("region", { name: "Desk panel", exact: true });
      const main = panel.getByRole("article", { name: "Desk panel", exact: true });
      await main.getByRole("button", { name: "Create Desk note", exact: true }).click();
      // The request reached real authority, but the application has not written.
      await page.getByRole("dialog", { name: "Important permission decision", exact: true }).waitFor();
      assert.equal(await notes.getByRole("button").count(), 0);
      await allowCreate(page);
      assert.equal(await notes.getByRole("button").count(), 0, "consent must not replay the refused request");
      await main.getByRole("button", { name: "Create Desk note", exact: true }).click();
      await notes.getByRole("button", { name: "Desk note", exact: true }).waitFor();
      assert.equal(await notes.getByRole("button").count(), 1);
      const second = await desktop.newWindow();
      await second.getByRole("region", { name: "Note list", exact: true })
        .getByRole("button", { name: "Desk note", exact: true }).waitFor();
      // The first view must stop preferring its saved local edit once the
      // matching state arrives, so a later write from another view is visible.
      const firstDraft = main.getByLabel("Desk draft", { exact: true });
      const otherPanel = second.getByRole("region", { name: "Desk panel", exact: true })
        .getByRole("article", { name: "Desk panel", exact: true });
      const otherDraft = otherPanel.getByLabel("Desk draft", { exact: true });
      await firstDraft.fill("saved in first view");
      await main.getByRole("button", { name: "Save Desk draft", exact: true }).click();
      await otherDraft.waitFor();
      await second.waitForFunction(() => {
        const field = document.querySelector('article[aria-label="Desk panel"] textarea');
        return field instanceof HTMLTextAreaElement && field.value === "saved in first view";
      });
      await otherDraft.fill("updated in second view");
      await otherPanel.getByRole("button", { name: "Save Desk draft", exact: true }).click();
      await page.waitForFunction(() => {
        const field = document.querySelector('article[aria-label="Desk panel"] textarea');
        return field instanceof HTMLTextAreaElement && field.value === "updated in second view";
      });
      await desktop.reconnect();
      await page.waitForFunction(() => {
        const field = document.querySelector('article[aria-label="Desk panel"] textarea');
        return field instanceof HTMLTextAreaElement && field.value === "updated in second view";
      });
      for (const name of ["Desk pages", "Desk overview", "Note menu"]) {
        await page.getByRole("region", { name, exact: true }).waitFor();
      }
      await page.setViewportSize({ width: 400, height: 720 });
      await panel.getByRole("article", { name: "Desk panel 3", exact: true }).waitFor();
      await page.waitForFunction(() => document.querySelector('section[aria-label="Desk panel"]')?.querySelectorAll("article").length === 3);
      assert.equal(await panel.getByRole("article").count(), 3);
      await panel.getByRole("button", { name: "More", exact: true }).click();
      await panel.getByRole("article", { name: "Desk panel 10", exact: true }).waitFor();
      await page.waitForFunction(() => document.activeElement?.getAttribute("aria-label") === "Desk panel 4");
      assert.equal(await panel.getByRole("article").count(), 10);
      await panel.getByText("Arrange this place", { exact: true }).click();
      await panel.getByRole("button", { name: "Hide Desk panel 10", exact: true }).click();
      await panel.getByRole("button", { name: "Show Desk panel 10", exact: true }).waitFor();
      await panel.getByRole("button", { name: "Move Desk panel 2 earlier", exact: true }).click();
      await page.waitForFunction(() => document.querySelector('section[aria-label="Desk panel"] article')?.getAttribute("aria-label") === "Desk panel 2");
      await page.getByRole("tab", { name: "Settings", exact: true }).click();
      await page.getByRole("region", { name: "Desk settings", exact: true }).waitFor();
      await page.getByRole("tab", { name: "Notes", exact: true }).click();
      await page.getByRole("region", { name: "Note menu", exact: true })
        .getByRole("button", { name: "Create note", exact: true }).click();
      const menuForm = page.getByRole("dialog", { name: "Create note", exact: true });
      await menuForm.getByLabel("Title", { exact: true }).fill("Menu note");
      await menuForm.getByRole("button", { name: "Run Create note", exact: true }).click();
      await notes.getByRole("button", { name: "Menu note", exact: true }).waitFor();
      await page.getByRole("button", { name: "Command palette", exact: true }).click();
      await page.getByRole("dialog", { name: "Command palette", exact: true })
        .getByRole("button", { name: "Nested Desk command", exact: true }).click();
      const unsupported = page.getByRole("dialog", { name: "Nested Desk command", exact: true });
      await unsupported.getByText("This command is not usable here: unsupported input.", { exact: true }).waitFor();
      assert.equal(await unsupported.getByRole("button", { name: "Run Nested Desk command", exact: true }).count(), 0);
      await unsupported.getByRole("button", { name: "Cancel", exact: true }).click();
      await submitPalette(page, "Palette note");
      await notes.getByRole("button", { name: "Palette note", exact: true }).waitFor();
      await second.getByRole("region", { name: "Note list", exact: true })
        .getByRole("button", { name: "Palette note", exact: true }).waitFor();
      assert.equal(await notes.getByRole("button").count(), 3);
      await notifyDesk(page);
      // Native application command drains the old Host before acquiring another.
      await desktop.reconnect();
      await notes.getByRole("button", { name: "Palette note", exact: true }).waitFor();
      assert.equal(await notes.getByRole("button").count(), 3, "reconnect must not submit any operation again");
      await page.waitForFunction(() => document.querySelector('section[aria-label="Desk panel"] article')?.getAttribute("aria-label") === "Desk panel 2");
      await panel.getByText("Arrange this place", { exact: true }).click();
      await panel.getByRole("button", { name: "Show Desk panel 10", exact: true }).waitFor();
      assert.equal(await panel.getByRole("article", { name: "Desk panel 10", exact: true }).count(), 0);
      await second.getByRole("status").filter({ hasText: "Connection: open" }).waitFor();
      await second.getByRole("region", { name: "Note list", exact: true })
        .getByRole("button", { name: "Menu note", exact: true }).waitFor();
      await page.getByRole("tab", { name: "History", exact: true }).click();
      const history = page.getByRole("region", { name: "History", exact: true });
      await history.getByRole("button", { name: "Refresh history", exact: true }).click();
      await history.getByRole("listitem").filter({ hasText: "app/issues.create" }).first().waitFor();
      await page.getByRole("tab", { name: "Notes", exact: true }).click();
      await page.getByRole("tab", { name: "Plugins", exact: true }).click();
      const plugin = page.getByRole("listitem", { name: "hana/desk", exact: true });
      await plugin.getByRole("button", { name: "Disable", exact: true }).click();
      await plugin.getByRole("button", { name: "Enable", exact: true }).waitFor();
      await page.getByRole("tab", { name: "Notes", exact: true }).click();
      await panel.getByText("No contributions", { exact: true }).waitFor();
      assert.equal(await notes.getByRole("button").count(), 3, "disabling a plugin must not erase application data");
      await page.getByRole("tab", { name: "Plugins", exact: true }).click();
      await plugin.getByRole("button", { name: "Enable", exact: true }).click();
      await plugin.getByRole("button", { name: "Disable", exact: true }).waitFor();
      await page.getByRole("tab", { name: "Notes", exact: true }).click();
      await main.getByRole("button", { name: "Create Desk note", exact: true }).waitFor();
    } finally { await desktop.close(); }
    // A fresh CLI Host observes durable effects only after every Electron window
    // and the previous Node Host have closed, so there is never a second writer.
    const cli = conversation(data, {}, installed.app);
    try {
      const notes = result<readonly { title: string }[]>(await cli.send(request("note.list")));
      assert.deepEqual(notes.map(note => note.title).sort(), ["Desk note", "Menu note", "Palette note"]);
    } finally { await cli.end(); }
    complete = true;
  } finally {
    if (complete && desktopsClosed()) await rm(data, { recursive: true });
    else process.stderr.write(`Retained Notes Desk evidence: ${data}\n`);
  }
});

test("same-account pairing restores an unsaved draft; refusal and another account cannot replay writes", async () => {
  assert.ok(installed?.desktop !== undefined);
  const hana = installed.desktop.plugins.find(plugin => plugin.id === "hana/desk");
  assert.ok(hana !== undefined);
  const data = await mkdtemp(join(tmpdir(), "ef-notes-desktop-pair-"));
  let complete = false;
  try {
    const owner = await openDesktop(installed.app, data, "local");
    try {
      const page = owner.window;
      await installDesk(page, hana.archive, hana.digest);
      const main = page.getByRole("region", { name: "Desk panel", exact: true })
        .getByRole("article", { name: "Desk panel", exact: true });
      const draft = main.getByLabel("Desk draft", { exact: true });
      await page.waitForFunction(() => {
        const field = document.querySelector('article[aria-label="Desk panel"] textarea');
        return field instanceof HTMLTextAreaElement && !field.disabled;
      });
      await draft.fill("private unsaved owner edit");
      await main.getByRole("button", { name: "Create Desk note", exact: true }).click();
      const decision = page.getByRole("dialog", { name: "Important permission decision", exact: true });
      await decision.getByRole("heading", { name: "app/issues.create", exact: true }).waitFor();
      assert.equal(await decision.getByRole("checkbox", { name: "Apply this decision to everyone", exact: true }).count(), 0);
      await decision.getByRole("button", { name: "Refuse app/issues.create", exact: true }).click();
      await decision.waitFor({ state: "hidden" });
      const second = await owner.newWindow();
      await owner.reconnect();
      await page.waitForFunction(() => {
        const field = document.querySelector('article[aria-label="Desk panel"] textarea');
        return field instanceof HTMLTextAreaElement && field.value === "private unsaved owner edit";
      });
      assert.equal(await draft.inputValue(), "private unsaved owner edit");
      await second.getByRole("status").filter({ hasText: "Connection: open" }).waitFor();
      const otherView = second.getByRole("region", { name: "Desk panel", exact: true })
        .getByRole("article", { name: "Desk panel", exact: true }).getByLabel("Desk draft", { exact: true });
      await otherView.waitFor();
      assert.equal(await otherView.inputValue(), "", "unsaved drafts belong to one browser view");
      await page.getByRole("region", { name: "Note list", exact: true }).getByText("No notes yet", { exact: true }).waitFor();
    } finally { await owner.close(); }
    // Fixed actor selection is a trusted application launch option. The previous
    // Host is closed before the other fixture instance opens the same data.
    const stranger = await openDesktop(installed.app, data, "other");
    try {
      const page = stranger.window;
      const strangerPanel = page.getByRole("region", { name: "Desk panel", exact: true })
        .getByRole("article", { name: "Desk panel", exact: true });
      await strangerPanel.getByText("Desk ready", { exact: true }).waitFor();
      await strangerPanel.getByText("Draft editing unavailable", { exact: true }).waitFor();
      assert.equal(await page.getByLabel("Desk draft", { exact: true }).count(), 0);
      assert.equal(await page.getByText("private unsaved owner edit", { exact: true }).count(), 0);
      await page.getByRole("tab", { name: "History", exact: true }).click();
      const history = page.getByRole("region", { name: "History", exact: true });
      await history.getByRole("button", { name: "Refresh history", exact: true }).click();
      await history.getByRole("alert").filter({ hasText: "History is unavailable to this connection." }).waitFor();
      await stranger.reconnect();
      await page.getByRole("tab", { name: "Notes", exact: true }).click();
      await strangerPanel.getByText("Desk ready", { exact: true }).waitFor();
      await strangerPanel.getByText("Draft editing unavailable", { exact: true }).waitFor();
      assert.equal(await page.getByLabel("Desk draft", { exact: true }).count(), 0);
    } finally { await stranger.close(); }
    const cli = conversation(data, {}, installed.app);
    try { assert.deepEqual(result(await cli.send(request("note.list"))), []); }
    finally { await cli.end(); }
    complete = true;
  } finally {
    if (complete && desktopsClosed()) await rm(data, { recursive: true });
    else process.stderr.write(`Retained Notes pairing evidence: ${data}\n`);
  }
});

test("installed Desk view acts, is revoked, and reopens through the ordinary Electron path", async () => {
  const installed = await installNotes({ desktop: true, i8b: true, electronI8b: true });
  const data = await mkdtemp(join(tmpdir(), "ef-notes-electron-i8b-"));
  let complete = false;
  try {
    const desk = installed.desktop?.plugins.find(plugin => plugin.id === "hana/desk");
    assert.ok(desk !== undefined);
    const desktop = await openDesktop(installed.app, data, "local", true);
    try {
      const page = desktop.window;
      const second = await desktop.newWindow();
      await second.getByRole("tab", { name: "Plugins", exact: true }).click();
      await installDesk(page, desk.archive, desk.digest, false);
      await Promise.all([page, second].map(window => window.getByRole("tab", { name: "Notes", exact: true }).click()));
      const contribution = page.getByRole("region", { name: "Desk contribution", exact: true });
      const create = contribution.getByRole("button", { name: "Create Desk note", exact: true });
      await Promise.all([create.waitFor(), second.getByRole("region", { name: "Desk contribution", exact: true }).waitFor()]);
      const old = await create.elementHandle();
      assert.ok(old !== null);
      const notes = page.getByRole("region", { name: "Note list", exact: true });
      await create.focus();
      await create.click();
      const decision = page.getByRole("dialog", { name: "Important permission decision", exact: true });
      await decision.getByRole("heading", { name: "app/issues.create", exact: true }).waitFor();
      assert.equal(await decision.evaluate(element => element.matches(":modal") && element.contains(document.activeElement)), true);
      assert.equal(await notes.getByRole("button").count(), 0);
      await allowCreate(page);
      await page.waitForFunction(element => element.matches(":focus"), old);
      assert.equal(await notes.getByRole("button").count(), 0, "answering the question must not replay the refused action");
      await create.click();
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
      // Request a different, still-ungranted effect and close the actual page while
      // its real Host question is open. Observe pagehide, not a synthetic event.
      await page.getByRole("button", { name: "Command palette", exact: true }).click();
      await page.getByRole("dialog", { name: "Command palette", exact: true })
        .getByRole("button", { name: "Notify from Desk", exact: true }).click();
      const notify = page.getByRole("dialog", { name: "Notify from Desk", exact: true });
      await notify.getByLabel("projectId", { exact: true }).fill("p1");
      await notify.getByRole("button", { name: "Run Notify from Desk", exact: true }).click();
      await page.getByRole("dialog", { name: "Important permission decision", exact: true })
        .getByRole("heading", { name: "host/notify", exact: true }).waitFor();
      await page.evaluate(() => { window.addEventListener("pagehide", () => console.info("i8c-real-pagehide"), { once: true }); });
      const pagehide = page.waitForEvent("console", { predicate: message => message.text() === "i8c-real-pagehide", timeout: 30_000 });
      await Promise.all([pagehide, desktop.close()]);
      assert.equal(page.isClosed(), true);
      assert.equal(desktopsClosed(), true);
    } finally { await desktop.close(); }
    const page = desk.manifest.contributes.find(item => item.id === "hana/desk/page");
    const file = desk.manifest.files.find(item => item.path === page?.views?.at(0)?.web && item.purpose === "view");
    assert.ok(file !== undefined);
    const receipts = desktop.i8bReceipts();
    const reads = receipts.filter(item => item.kind === "notes-i8b-read").map(item => item.value);
    assert.ok(reads.length > 0, "the installed source must complete an actual Host read");
    for (const value of reads) {
      assert.ok(value !== null && typeof value === "object" && "packageDigest" in value && "fileDigest" in value && "size" in value && "bytes" in value && "connection" in value && "controlledRead" in value && "controlledReleased" in value && "active" in value && "held" in value && "acquiredActive" in value && "acquiredHeld" in value);
      assert.equal(value.packageDigest, desk.digest); assert.equal(value.fileDigest, file.digest);
      assert.equal(value.size, file.size); assert.equal(value.bytes, file.size);
      assert.ok(typeof value.connection === "number" && Number.isSafeInteger(value.connection));
      assert.ok(typeof value.acquiredActive === "number" && value.acquiredActive > 0 && typeof value.acquiredHeld === "number" && value.acquiredHeld > 0);
    }
    assert.ok(new Set(reads.map(value => (value as { connection: number }).connection)).size >= 2, "independent connections read the same authorized file");
    const controlled = reads.filter(value => value !== null && typeof value === "object" && "controlledRead" in value && value.controlledRead === true && "controlledReleased" in value && value.controlledReleased === true);
    assert.equal(new Set(controlled.map(value => (value as { connection: number }).connection)).size, 2, "two verified reads from independent connections reached the controlled overlap");
    assert.ok(reads.some(value => value !== null && typeof value === "object" && "active" in value && "held" in value && value.active === 0 && value.held === 0), "an actual lease settled");
    const frames = receipts.filter(item => item.kind === "notes-i8b-frame").map(item => item.value);
    for (const value of frames) {
      assert.ok(value !== null && typeof value === "object" && "fixture" in value);
      assert.deepEqual(value.fixture, { plugin: desk.id, contribution: "hana/desk/page", digest: desk.digest, view: 0 });
    }
    const completed = new Set(frames.filter(value => value !== null && typeof value === "object" && "kind" in value && value.kind === "asset-complete" && "retained" in value && typeof value.retained === "number" && value.retained > 0 && "connection" in value && typeof value.connection === "number").map(value => (value as { connection: number }).connection));
    for (const value of controlled) assert.ok(completed.has((value as { connection: number }).connection), "each controlled source reached a retained response");
    assert.ok(frames.some(value => value !== null && typeof value === "object" && "kind" in value && value.kind === "asset-frame" && "encodedTextBytes" in value && typeof value.encodedTextBytes === "number" && value.encodedTextBytes > 0 && "held" in value && typeof value.held === "number" && value.held > 0));
    assert.ok(frames.some(value => value !== null && typeof value === "object" && "kind" in value && value.kind === "asset-complete" && "retained" in value && typeof value.retained === "number" && value.retained > 0));
    process.stdout.write(`Notes I8b custody receipts: ${JSON.stringify(receipts)}\n` +
      "The first two verified reads used controlled overlap; this is not normal timing. Excluded: SQLite and Chromium native allocations, IPC/OS buffers, GC and realm retirement. Reservations are not measured memory.\n");
    complete = true;
  } finally {
    if (complete && desktopsClosed()) { await installed.dispose(); await rm(data, { recursive: true }); }
    else process.stderr.write(`Retained Notes I8b evidence: ${data}\n`);
  }
});
