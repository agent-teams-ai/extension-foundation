import assert from "node:assert/strict";
import type { Page } from "playwright";

export async function allowCreate(page: Page): Promise<void> {
  const decision = page.getByRole("dialog", { name: "Important permission decision", exact: true });
  await decision.getByRole("heading", { name: "app/issues.create", exact: true }).waitFor();
  const everyone = decision.getByRole("checkbox", { name: "Apply this decision to everyone", exact: true });
  const always = decision.getByRole("button", { name: "Always allow app/issues.create", exact: true });
  assert.equal(await everyone.count(), 0, "a personal question must not imply an everyone grant");
  assert.equal(await always.isDisabled(), false);
  await always.click();
  await decision.waitFor({ state: "hidden" });
}

export async function submitPalette(page: Page, title: string): Promise<void> {
  await page.getByRole("button", { name: "Command palette", exact: true }).click();
  await page.getByRole("dialog", { name: "Command palette", exact: true })
    .getByRole("button", { name: "Create note from Desk", exact: true }).click();
  const form = page.getByRole("dialog", { name: "Create note from Desk", exact: true });
  await form.getByLabel("Project", { exact: true }).fill("p1");
  await form.getByLabel("Title", { exact: true }).fill(title);
  await form.getByRole("button", { name: "Run Create note from Desk", exact: true }).click();
}

/** The window submits only the Host-issued reviewed reference. */
export async function installDesk(page: Page, archive: string, digest: string, returnToNotes = true): Promise<void> {
  await page.getByRole("tab", { name: "Plugins", exact: true }).click();
  const install = page.getByRole("region", { name: "Install plugin", exact: true });
  await install.getByLabel("Package file source", { exact: true }).fill("file:" + archive);
  await install.getByRole("button", { name: "Preview package", exact: true }).click();
  const preview = install.getByRole("article", { name: "Installation preview", exact: true });
  await preview.getByRole("heading", { name: "hana/desk 1.0.0", exact: true }).waitFor();
  await preview.getByText("Digest: " + digest, { exact: true }).waitFor();
  await preview.getByRole("button", { name: "Install fresh", exact: true }).click();
  const selected = install.getByRole("status").filter({ hasText: "Installation: selected" });
  const check = install.getByRole("button", { name: "Check installation status", exact: true });
  const deadline = performance.now() + 30_000;
  for (;;) {
    const alerts = await install.getByRole("alert").allTextContents();
    if (alerts.length > 0) throw new Error("installation-alert: " + alerts.join("; "));
    const states = await install.getByRole("status").allTextContents();
    if (states.some(state => state.includes("Installation: selected"))) break;
    if (states.some(state => state.includes("Installation: refused"))) throw new Error("installation-refused");
    if (states.some(state => state.includes("Installation: unavailable"))) throw new Error("installation-outcome-unavailable");
    const remaining = Math.ceil(deadline - performance.now());
    if (remaining <= 0) throw new Error("installation-selection-timeout");
    // Observe the original operation; never submit the reviewed installation twice.
    if (await check.isEnabled()) await check.click({ timeout: remaining });
    await new Promise<void>(resolve => { setTimeout(resolve, 100); });
  }
  await selected.waitFor({ timeout: Math.max(1, Math.ceil(deadline - performance.now())) });
  await check.click({ timeout: Math.max(1, Math.ceil(deadline - performance.now())) });
  while (!(await check.isEnabled())) {
    if (performance.now() >= deadline) throw new Error("installation-selection-timeout");
    await new Promise<void>(resolve => { setTimeout(resolve, 100); });
  }
  const alerts = await install.getByRole("alert").allTextContents();
  if (alerts.length > 0) throw new Error("installation-alert: " + alerts.join("; "));
  await selected.waitFor({ timeout: Math.max(1, Math.ceil(deadline - performance.now())) });
  if (returnToNotes) await page.getByRole("tab", { name: "Notes", exact: true }).click();
}

export async function notifyDesk(page: Page): Promise<void> {
  const submit = async () => {
    await page.getByRole("button", { name: "Command palette", exact: true }).click();
    await page.getByRole("dialog", { name: "Command palette", exact: true })
      .getByRole("button", { name: "Notify from Desk", exact: true }).click();
    const form = page.getByRole("dialog", { name: "Notify from Desk", exact: true });
    await form.getByLabel("projectId", { exact: true }).fill("p1");
    await form.getByRole("button", { name: "Run Notify from Desk", exact: true }).click();
  };
  await submit();
  const decision = page.getByRole("dialog", { name: "Important permission decision", exact: true });
  await decision.getByRole("heading", { name: "host/notify", exact: true }).waitFor();
  assert.equal(await decision.getByRole("checkbox", { name: "Apply this decision to everyone", exact: true }).count(), 0);
  await decision.getByRole("button", { name: "Always allow host/notify", exact: true }).click();
  await decision.waitFor({ state: "hidden" });
  const notifications = page.getByRole("region", { name: "Notifications", exact: true });
  await page.getByText("The command result was not confirmed. Check the current state and decisions before submitting another command.", { exact: true }).waitFor();
  assert.equal(await notifications.getByText("Desk is ready", { exact: true }).count(), 0);
  const form = page.getByRole("dialog", { name: "Notify from Desk", exact: true });
  assert.equal(await form.getByLabel("projectId", { exact: true }).inputValue(), "p1");
  await form.getByRole("button", { name: "Run Notify from Desk", exact: true }).click();
  const open = notifications.getByRole("button", { name: "Open Desk is ready", exact: true });
  await open.waitFor();
  assert.equal(await open.count(), 1);
  await open.click();
  await page.waitForFunction(() => document.activeElement?.getAttribute("aria-label") === "Desk pages");
}
