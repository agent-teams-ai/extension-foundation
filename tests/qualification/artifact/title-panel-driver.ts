import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { chromium, type BrowserContext, type Page } from "playwright";

interface PanelCounters { readonly commands: number; readonly titleReads: number; readonly confirmations: number; readonly displays: number }
export interface TitlePanelBrowserControls {
  /** Narrow bootstrap handle from attachTitlePanel, not a registry or a second Host. */
  readonly refresh: (page: Page) => Promise<void>;
  readonly close: (page: Page) => Promise<void>;
  readonly inspect: () => Promise<PanelCounters>;
  readonly holdNextAdmission: () => Promise<{ readonly entered: Promise<void>; readonly release: () => void }>;
  readonly switchOwnerTab: () => Promise<void>;
  readonly stageUpdate: () => Promise<void>;
  readonly setCommandRevision: (revision: number) => Promise<void>;
  readonly setVisible: (visible: boolean) => Promise<void>;
  readonly setSnapshotMode: (mode: "normal" | "external-markup" | "command-text") => Promise<void>;
  readonly holdNext: () => Promise<{ readonly entered: Promise<void>; readonly settled: Promise<void>; readonly release: () => void }>;
}

/** Presentation proof only. Controls must target the actual qualified CHAIN/RUN/LMU TEST session. */
export async function observeTitlePanelBrowser(context: BrowserContext, input: {
  readonly ownerUrl: string; readonly secondTabUrl: string; readonly otherUserUrl: string; readonly bundlePath: string; readonly bundleSha256: string;
  readonly expectedInitial: string; readonly expectedReplacement: string; readonly controls: TitlePanelBrowserControls;
}) {
  const pages: Page[] = [];
  const errors: string[] = [];
  const received: string[] = [];
  const externalRequests: string[] = [];
  const open = async (url: string) => {
    const page = await context.newPage(); pages.push(page);
    page.on("pageerror", error => { errors.push(error.name); });
    page.on("request", request => { if (new URL(request.url()).origin !== new URL(url).origin) externalRequests.push(request.url()); });
    const bundleUrl = new URL(input.bundlePath, url).href;
    const [response] = await Promise.all([
      page.waitForResponse(value => value.url() === bundleUrl, { timeout: 15_000 }),
      page.goto(url, { timeout: 15_000 }),
    ]);
    assert.equal(response.status(), 200);
    const digest = createHash("sha256").update(await response.body()).digest("hex");
    assert.equal(digest, input.bundleSha256, "browser must receive the qualified presentation bytes");
    received.push(digest);
    await input.controls.refresh(page);
    return page;
  };
  const panel = (page: Page) => page.locator('[data-title-panel="personal"]');
  const run = (page: Page) => page.locator('[data-title-action="run"]');
  const status = (page: Page) => page.locator("[data-title-status]");
  const waitText = async (page: Page, text: string) => {
    await page.waitForFunction(expected => document.querySelector("[data-title-status]")?.textContent === expected,
      text, { timeout: 30_000 });
    assert.equal(await status(page).textContent(), text);
  };
  const observed = async (pending: Promise<void>, code: string) => {
    let alarm: ReturnType<typeof setTimeout> | undefined;
    try { await Promise.race([pending, new Promise<never>((_, reject) => {
      alarm = setTimeout(() => reject(new Error(code)), 60_000);
    })]); } finally { if (alarm !== undefined) clearTimeout(alarm); }
  };
  let held: Awaited<ReturnType<TitlePanelBrowserControls["holdNext"]>> | undefined;
  let admission: Awaited<ReturnType<TitlePanelBrowserControls["holdNextAdmission"]>> | undefined;
  try {
    let owner = await open(input.ownerUrl);
    const origin = await owner.evaluate(() => performance.timeOrigin);
    assert.equal(await panel(owner).count(), 1);
    const firstRevision = await panel(owner).getAttribute("data-snapshot-revision");
    assert.ok(firstRevision);
    const initial = await input.controls.inspect();
    const confirm = owner.locator('[data-title-action="confirm"]');
    if (await confirm.isVisible()) {
      await confirm.click();
      await waitText(owner, "Personal check confirmed");
      const confirmed = await input.controls.inspect();
      assert.equal(confirmed.confirmations, initial.confirmations + 1);
      assert.equal(confirmed.titleReads, initial.titleReads, "confirmation must not read a document");
    }
    const beforeClick = await input.controls.inspect();
    await run(owner).click();
    await waitText(owner, input.expectedInitial);
    const first = await input.controls.inspect();
    assert.equal(first.commands, beforeClick.commands + 1);
    assert.equal(first.titleReads, beforeClick.titleReads + 1, "one explicit click reads one field");
    const other = await open(input.otherUserUrl);
    assert.equal(await panel(other).count(), 0);
    assert.equal(await other.locator("[data-title-status]").count(), 0);
    assert.equal(await other.locator("[data-title-author]").count(), 0);
    const ownerClick = await owner.evaluate(async () => { const response = await fetch("./snapshot"); return (await response.json()).click; });
    const otherRefusal = await other.evaluate(async click => { const response = await fetch("./invoke", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(click) }); return { status: response.status, value: await response.json() }; }, ownerClick);
    const absentRefusal = await other.evaluate(async click => { const response = await fetch("./invoke", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...click, document: "TEST-missing-document" }) }); return { status: response.status, value: await response.json() }; }, ownerClick);
    assert.deepEqual(otherRefusal, absentRefusal, "another user cannot distinguish absent from inaccessible owner documents");
    assert.deepEqual(otherRefusal, { status: 403, value: { status: "refused", code: "scope-denied" } });
    const otherObserved = await input.controls.inspect();
    assert.equal(otherObserved.titleReads, first.titleReads);
    const beforeHidden = await input.controls.inspect();
    await input.controls.setVisible(false); await input.controls.refresh(owner);
    assert.equal(await panel(owner).count(), 0);
    assert.deepEqual(await input.controls.inspect(), beforeHidden);
    await input.controls.setVisible(true); await input.controls.refresh(owner);
    assert.equal(await panel(owner).count(), 1);
    assert.equal(await owner.locator('[data-title-action="confirm"]').isVisible(), false, "hiding does not revoke existing consent");
    await input.controls.setSnapshotMode("external-markup"); await input.controls.refresh(owner);
    assert.equal(await panel(owner).count(), 0);
    assert.deepEqual(await input.controls.inspect(), beforeHidden);
    assert.deepEqual(externalRequests, []);
    await input.controls.setSnapshotMode("command-text"); await input.controls.refresh(owner);
    assert.equal(await owner.locator("h2").textContent(), "invoke confirm delete");
    assert.deepEqual(await input.controls.inspect(), beforeHidden, "text cannot dispatch an operation");
    await input.controls.setSnapshotMode("normal"); await input.controls.refresh(owner);
    const oldClick = await owner.evaluate(async () => { const response = await fetch("./snapshot"); return (await response.json()).click; });
    await input.controls.stageUpdate();
    await input.controls.refresh(owner);
    assert.equal(await owner.locator("[data-title-pending-update]").textContent().then(text => text?.includes("[BUG] Empty title")), true);
    assert.equal(await owner.locator("[data-title-trial-case]").count(), 3, "the existing three completed trial vectors remain distinct");
    const additionalDescription = await owner.locator("[data-title-additional-control]").textContent();
    assert.ok(additionalDescription !== null);
    assert.ok(additionalDescription?.includes("Component names must occupy at least two UTF-8 bytes inside parentheses."));
    assert.ok(additionalDescription.includes("[BUG] (A) Empty title"));
    assert.ok(additionalDescription.includes("Previously: fits. Expected after update: remark."));
    await owner.locator('[data-title-action="approve-update"]').click();
    await waitText(owner, "Personal check updated");
    const beforeStale = await input.controls.inspect();
    const refusedOld = await owner.evaluate(async click => { const response = await fetch("./invoke", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(click) }); return response.json(); }, oldClick);
    assert.deepEqual(refusedOld, { status: "refused", code: "stale-context" });
    const stale = await input.controls.inspect();
    assert.equal(stale.commands, beforeStale.commands + 1);
    assert.equal(stale.titleReads, beforeStale.titleReads);
    assert.notEqual(await panel(owner).getAttribute("data-snapshot-revision"), firstRevision);
    await run(owner).click();
    await waitText(owner, input.expectedReplacement);
    assert.equal(await owner.evaluate(() => performance.timeOrigin), origin, "rule update must preserve the open page");
    // A distinct tab scope, with the very same actor/document/revision and admitted generation.
    const previousTab = owner;
    const previousTabClick = await previousTab.evaluate(async () => (await (await fetch("./snapshot")).json()).click);
    held = await input.controls.holdNext();
    await run(previousTab).click();
    await observed(held.entered, "title-tab-switch-native-response-not-observed");
    const beforeTabSwitch = await input.controls.inspect();
    admission = await input.controls.holdNextAdmission();
    const delayedAdmission = previousTab.evaluate(async click => {
      const response = await fetch("./invoke", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(click) });
      return { status: response.status, value: await response.json() };
    }, previousTabClick);
    await observed(admission.entered, "title-old-tab-admission-not-held");
    await input.controls.switchOwnerTab();
    owner = await open(input.secondTabUrl);
    const newTabOrigin = await owner.evaluate(() => performance.timeOrigin);
    const newTabClick = await owner.evaluate(async () => (await (await fetch("./snapshot")).json()).click);
    assert.deepEqual(newTabClick, previousTabClick, "Only tab scope changes; actor, document, revision and admitted candidate remain identical");
    assert.equal(await run(owner).isDisabled(), true, "An old tab's personal grant must not cross into a new tab scope");
    assert.equal((await input.controls.inspect()).titleReads, beforeTabSwitch.titleReads);
    await owner.locator('[data-title-action="confirm"]').click();
    await waitText(owner, "Personal check confirmed");
    assert.equal((await input.controls.inspect()).confirmations, beforeTabSwitch.confirmations + 1);
    await run(owner).click();
    await waitText(owner, input.expectedReplacement);
    const beforeOldTabClick = await input.controls.inspect();
    admission.release(); admission = undefined;
    assert.deepEqual(await delayedAdmission, { status: 403, value: { status: "refused", code: "scope-denied" } });
    assert.deepEqual(await input.controls.inspect(), beforeOldTabClick, "A request held before admission must not use the replacement tab's Host or grant");
    assert.equal(beforeOldTabClick.displays, beforeTabSwitch.displays + 1, "The new tab must receive its own actual native result");
    const oldTabRefusal = await previousTab.evaluate(async click => {
      const response = await fetch("./invoke", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(click) });
      return { status: response.status, value: await response.json() };
    }, previousTabClick);
    assert.deepEqual(oldTabRefusal, { status: 403, value: { status: "refused", code: "scope-denied" } });
    assert.deepEqual(await input.controls.inspect(), beforeOldTabClick, "A newly confirmed tab grant cannot authorize the old tab");
    held.release(); await observed(held.settled, "title-old-tab-response-not-settled"); held = undefined;
    await previousTab.waitForFunction(() => document.querySelector('[data-title-panel="personal"]') === null, undefined, { timeout: 30_000 });
    await input.controls.refresh(previousTab);
    assert.equal(await panel(previousTab).count(), 0, "A late old-tab response must not reach either active panel");
    assert.equal(await status(previousTab).count(), 0);
    assert.equal((await input.controls.inspect()).displays, beforeOldTabClick.displays, "The old native response must never be admitted to a receiver");
    await waitText(owner, input.expectedReplacement);
    assert.equal(await previousTab.evaluate(() => performance.timeOrigin), origin, "Tab switch must not reload the old page");
    assert.equal(await owner.evaluate(() => performance.timeOrigin), newTabOrigin, "New-tab positive invocation must not reload");
    await input.controls.setCommandRevision(999);
    await input.controls.refresh(owner);
    assert.equal(await run(owner).isDisabled(), true);
    await waitText(owner, "Check unavailable: incompatible command");
    const incompatible = await input.controls.inspect();
    await run(owner).evaluate((element: HTMLButtonElement) => element.click());
    assert.deepEqual(await input.controls.inspect(), incompatible, "incompatible UI must send zero commands");
    await input.controls.setCommandRevision(1);
    await input.controls.refresh(owner);
    held = await input.controls.holdNext();
    const beforeClosed = await input.controls.inspect();
    await run(owner).click();
    await observed(held.entered, "title-panel-held-command-not-observed");
    // Keep a detached button reference so handler removal is tested independently of DOM removal.
    await run(owner).evaluate(element => { (window as Window & { __efDetachedTitleButton?: Element }).__efDetachedTitleButton = element; });
    await input.controls.close(owner);
    assert.equal(await panel(owner).count(), 0);
    await owner.evaluate(() => { const state = window as Window & { __efDetachedTitleButton?: HTMLButtonElement };
      state.__efDetachedTitleButton?.click(); delete state.__efDetachedTitleButton; });
    assert.equal((await input.controls.inspect()).commands, beforeClosed.commands + 1);
    held.release(); await observed(held.settled, "title-panel-late-command-not-settled"); held = undefined;
    await input.controls.refresh(owner);
    assert.equal(await panel(owner).count(), 0, "close suppresses a late result and later refreshes");
    assert.deepEqual(errors, []);
    assert.deepEqual(externalRequests, []);
    return { status: "passed", presentation: "actual-Chromium-DOM", receivedBundleSha256: received,
      oneClickOneField: true, visibilityPreservesConsent: true, maliciousMarkupRejected: true, textDispatchedCommands: 0, otherUserPanelAbsent: true, staleButtonReadCount: 0, incompatibleCommands: 0,
      updatedWithoutReload: true, tabSwitch: { sameActorDocumentRevision: true, oldNativeResponseSuppressed: true, retiredAdmissionRefused: true, freshTabConfirmation: true, newTabNativeResult: true, noReload: true }, detachedHandlers: true, nativeEvidence: "retained-by-backend-qualification-separately" };
  } finally {
    held?.release(); admission?.release();
    for (const page of pages) if (!page.isClosed()) await page.close();
  }
}

/** Reuses this browser fixture's pinned Playwright installation and qualified Chromium executable. */
export async function withTitlePanelBrowser<Result>(run: (context: BrowserContext) => Promise<Result>): Promise<Result> {
  const executablePath = process.env["EF_QUALIFICATION_BROWSER"] ?? process.env["C6A_CHROMIUM"];
  const browser = await chromium.launch({ headless: true, ...(executablePath === undefined ? {} : { executablePath }), args: ["--no-sandbox"] });
  try {
    const context = await browser.newContext();
    try { return await run(context); } finally { await context.close(); }
  } finally { await browser.close(); }
}
