import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import type { BrowserContext, Page } from "playwright";

const object = (value: unknown): Record<string, unknown> => {
  assert.ok(typeof value === "object" && value !== null && !Array.isArray(value));
  return value as Record<string, unknown>;
};
const borrowed = { revision: 0, text: "seed" };
const oldValue = { status: "returned", generationId: "A", value: { status: "published", revision: 0, content: "Document r0\nseed" } };
const newValue = { status: "returned", generationId: "B", value: { status: "published", revision: 0, content: "[Document r0]\n> seed" } };

/** Run on the existing hosted Chromium origin; no new server or browser policy. */
export async function observeDurableBrowser(context: BrowserContext, url: string, bundleSha256: string) {
  const pages: Page[] = [];
  const errors: string[] = [];
  const received: string[] = [];
  const bundleUrl = new URL("/durable.js", url).href;
  const page = async () => {
    const next = await context.newPage(); pages.push(next);
    next.on("pageerror", error => { errors.push(error.name); });
    const [response] = await Promise.all([
      next.waitForResponse(value => value.url() === bundleUrl, { timeout: 15_000 }),
      next.goto(url, { timeout: 15_000 }),
    ]);
    assert.equal(response.status(), 200);
    const digest = createHash("sha256").update(await response.body()).digest("hex");
    assert.equal(digest, bundleSha256, "actual browser received different installed bundle bytes");
    received.push(digest);
    await next.waitForFunction("window.__efDurableBrowser !== undefined || window.__efDurableError !== undefined", undefined, { timeout: 15_000 });
    assert.equal(await next.evaluate("window.__efDurableError"), undefined, "browser-bootstrap-failed");
    return next;
  };
  const invoke = async (tab: Page, method: string): Promise<unknown> => {
    let timeout: ReturnType<typeof setTimeout> | undefined;
    try { return await Promise.race([tab.evaluate("window.__efDurableBrowser." + method),
      new Promise<never>((_, reject) => { timeout = setTimeout(() => reject(new Error("durable-browser-command-timeout:" + method)), 15_000); })]); }
    finally { if (timeout !== undefined) clearTimeout(timeout); }
  };
  const inspect = (tab: Page) => invoke(tab, "inspect()").then(object);
  const expectResources = async (tab: Page, wanted: readonly string[], acquired: number, released: number, accepted: number, receiverCalls: number) => {
    const state = await inspect(tab);
    assert.deepEqual(state.markers, wanted); assert.deepEqual(state.actualMarkers, wanted);
    assert.equal(state.prepared, acquired); assert.equal(state.acquired, acquired); assert.equal(state.released, released);
    assert.equal(state.receiverCalls, receiverCalls); assert.equal(state.accepted, accepted);
    assert.deepEqual(state.borrowed, borrowed);
    assert.equal(await tab.locator("#borrowed-document").textContent(), "seed");
    return state;
  };
  try {
    const a = await page(); const b = await page();
    assert.deepEqual(await invoke(a, "refusals"), ["unsupported-required-revision", "invalid-contribution-payload"]);
    const opened = object(await invoke(a, 'open("create")'));
    assert.equal(opened.status, "attached"); assert.equal(object(opened.head).generationId, "A");
    assert.ok(opened.persistence === "best-effort" || opened.persistence === "persistent");
    assert.deepEqual(await invoke(a, "invoke()"), oldValue);
    assert.equal(await a.locator('output[data-generation="A"]').textContent(), oldValue.value.content);
    const refused = object(await invoke(a, "refuseWrongCandidate()"));
    assert.deepEqual(refused.planning, { status: "refused", reason: "candidate-mismatch" });
    assert.equal(object(refused.preparation).status, "not-started");
    await expectResources(a, ["A"], 1, 0, 1, 1);
    await invoke(a, "hold()");
    const publication = object(await invoke(a, "update()"));
    assert.equal(publication.status, "committed");
    const receipt = object(publication.receipt);
    assert.deepEqual(receipt.previousHead, opened.head);
    assert.equal(object(receipt.head).generationId, "B");
    const retained = await expectResources(a, ["A", "B"], 2, 0, 1, 1);
    assert.deepEqual(retained.head, receipt.head);
    assert.deepEqual(await invoke(a, "invoke()"), newValue);
    assert.equal(await a.locator('output[data-generation="B"]').textContent(), newValue.value.content);
    const competing = object(await invoke(b, "competingPage()"));
    assert.equal(competing.code, "domain-busy");
    assert.deepEqual(object(competing.status).head, receipt.head);
    assert.deepEqual(object(competing.status).candidate, object(receipt.request).candidate);
    await expectResources(b, [], 0, 0, 0, 0);
    const drained = object(await invoke(a, "release()"));
    assert.deepEqual(drained.outcome, { status: "returned", generationId: "A", value: { status: "rejected", reason: "denied" } });
    assert.deepEqual(object(drained.completion).publication, publication);
    await expectResources(a, ["B"], 2, 1, 2, 3);
    const original = object(await invoke(a, "original()"));
    assert.equal(original.status, "known"); assert.equal(original.disposition, "completed"); assert.deepEqual(original.receipt, receipt);
    await invoke(a, "close()");
    const retired = await expectResources(a, [], 2, 2, 2, 3); await a.close();
    const reopened = object(await invoke(b, 'open("openExisting")'));
    assert.equal(reopened.status, "attached"); assert.deepEqual(reopened.head, receipt.head);
    await expectResources(b, ["B"], 1, 0, 0, 0);
    assert.deepEqual(await invoke(b, "original()"), original);
    assert.deepEqual(await invoke(b, "invoke()"), newValue);
    assert.equal(await b.locator('output[data-generation="B"]').textContent(), newValue.value.content);
    assert.equal(await invoke(b, "disable()"), "applied"); await invoke(b, "close()");
    const reopenedRetired = await expectResources(b, [], 1, 1, 1, 1); await b.close();
    const c = await page(); const disabled = object(await invoke(c, 'open("openExisting")'));
    assert.equal(disabled.status, "disabled"); assert.deepEqual(disabled.head, receipt.head);
    assert.deepEqual(await invoke(c, "original()"), original);
    const disabledState = await expectResources(c, [], 0, 0, 0, 0);
    await invoke(c, "close()"); await c.close();
    assert.deepEqual(errors, []);
    assert.deepEqual(received, Array<string>(3).fill(bundleSha256));
    return { status: "passed", receivedBundleSha256: received, profile: "trusted-preloaded-browser-format/v1", persistence: opened.persistence,
      initial: opened, publication, retained, competing, retired, reopened, reopenedRetired, disabled, disabledState,
      original, exactReceiptPreserved: true, actualDomCleanup: true, noAutomaticReplay: true, storagePartitionOnly: true };
  } finally {
    // Error cleanup is not claimed as successful ordinary close; always release the browser contexts.
    for (const tab of pages) if (!tab.isClosed()) await tab.close();
  }
}
