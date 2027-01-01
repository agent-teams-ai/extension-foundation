import assert from "node:assert/strict"
import { spawn } from "node:child_process"
import { createHash } from "node:crypto"
import { mkdtemp, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { createInterface } from "node:readline"
import { test } from "node:test"
import { build } from "esbuild"
import { chromium, firefox, webkit } from "playwright"
import type { Browser, BrowserContext, Page } from "playwright"
import { WebSocket } from "ws"
import type { startW1Browser, W1BrowserConfig } from "./desktop-w1-browser-page.ts"
import { trustedDeskArchiveView } from "./desktop-w1-fixture.ts"
import { installNotes } from "./install.ts"

declare global { interface Window { __w1: Awaited<ReturnType<typeof startW1Browser>> } }

/** One installed TEST process owns the real Notes Host, DB and WebSocket server. */
function owner(application: string) {
  const child = spawn(process.execPath, [join(application, "e2e/desktop-i8b-process.ts")], { stdio: ["pipe", "pipe", "inherit"] })
  const replies = createInterface({ input: child.stdout })[Symbol.asyncIterator]()
  const exited = new Promise<{ readonly code: number | null; readonly signal: NodeJS.Signals | null }>(resolve => {
    child.once("exit", (code, signal) => resolve({ code, signal }))
  })
  return {
    send: async (value: object): Promise<unknown> => {
      await new Promise<void>((resolve, reject) => child.stdin.write(JSON.stringify(value) + "\n", error => error == null ? resolve() : reject(error)))
      const reply = await replies.next()
      if (reply.done === true) throw new Error("i8b-test-owner-ended")
      return JSON.parse(reply.value) as unknown
    },
    close: async (): Promise<void> => {
      child.stdin.end()
      const result = await exited
      assert.deepEqual(result, { code: 0, signal: null })
    },
  }
}

function ready(value: unknown): { readonly origin: string; readonly cookieName: string; readonly session: string } {
  if (typeof value !== "object" || value === null || !("kind" in value) || value.kind !== "ready" ||
      !("origin" in value) || typeof value.origin !== "string" || !("cookieName" in value) || typeof value.cookieName !== "string" ||
      !("session" in value) || typeof value.session !== "string") throw new Error("i8b-test-owner-not-ready")
  return { origin: value.origin, cookieName: value.cookieName, session: value.session }
}
function stats(value: unknown, kind: "stats" | "closed") {
  if (typeof value !== "object" || value === null || !("kind" in value) || value.kind !== kind ||
      !("reads" in value) || typeof value.reads !== "number" || !("connections" in value) || typeof value.connections !== "number" ||
      !("usage" in value) || typeof value.usage !== "object" || value.usage === null ||
      !("active" in value.usage) || typeof value.usage.active !== "number" || !("bytes" in value.usage) || typeof value.usage.bytes !== "number") {
    throw new Error("i8b-test-owner-status-invalid")
  }
  return { reads: value.reads, connections: value.connections, active: value.usage.active, bytes: value.usage.bytes }
}

/** Negative handshake controls use only this disposable server, never an external target. */
function accepted(origin: string, headers: Readonly<Record<string, string>>): Promise<boolean> {
  const url = new URL("/socket", origin); url.protocol = "ws:"
  return new Promise((resolve) => {
    const socket = new WebSocket(url, { headers })
    socket.once("open", () => { socket.terminate(); resolve(true) })
    socket.once("error", () => resolve(false))
    socket.once("unexpected-response", (_request, response) => { response.resume(); socket.terminate(); resolve(false) })
  })
}

async function newPage(browser: Browser, origin: string, cookieName: string, session: string): Promise<{ readonly context: BrowserContext; readonly page: Page }> {
  const context = await browser.newContext()
  await context.addCookies([{ name: cookieName, value: session, url: origin, httpOnly: true, sameSite: "Strict" }])
  const page = await context.newPage()
  await page.goto(origin + "/")
  await page.waitForFunction(() => typeof window.__w1 === "object")
  return { context, page }
}

/** An archive-backed Host read, not a built-in or a fixture byte substitute. */
test("trusted Kit view mounts through the actual Notes asset route", async () => {
  const installed = await installNotes({ desktop: true, i8b: true })
  const data = await mkdtemp(join(tmpdir(), "ef-i8b-w1-"))
  let released = false
  let browser: Browser | undefined
  let processOwner: ReturnType<typeof owner> | undefined
  let serverReady = false
  try {
    const fixture = trustedDeskArchiveView(installed)
    const frame = 1_048_576
    // Explicit TEST capacities exercise the contract; they are not physical-memory or production limits.
    const config: W1BrowserConfig = { plugin: "hana/desk", contribution: fixture.contribution, target: fixture.target,
      packageDigest: fixture.packageDigest, view: fixture.view, webDigest: fixture.webDigest, webSize: fixture.webSize,
      input: { projectId: "p1" }, clientBytes: 32 * frame, clientTransfers: 1,
      pageBytes: 64 * frame, webCharge: 32 * frame, styleCharge: 16 * frame,
      transportLimits: { maxFrameBytes: frame, maxQueuedMessages: 16, maxQueuedBytes: 2 * frame, maxBufferedBytes: 2 * frame } }
    const result = await build({ absWorkingDir: installed.app,
      stdin: { contents: `import { startW1Browser } from "./desktop-w1-browser-page.ts"; globalThis.__w1 = await startW1Browser(${JSON.stringify(config)});`,
        resolveDir: join(installed.app, "e2e"), sourcefile: "w1-bootstrap.ts", loader: "ts" },
      write: false, bundle: true, format: "esm", platform: "browser", target: "es2024" })
    const script = result.outputFiles[0]?.contents
    assert.ok(script !== undefined)
    await writeFile(join(installed.app, "e2e/w1-browser-page.js"), script)
    processOwner = owner(installed.app)
    const initial = ready(await processOwner.send({ data, fixture, scriptSha256: createHash("sha256").update(script).digest("hex"),
      actor: { kind: "person", id: "local" },
      transport: { maxConnections: 4, maxIncomingBytes: frame, maxQueuedMessages: 16, maxQueuedBytes: 2 * frame,
        maxOutgoingBytes: frame, maxScriptBytes: 16 * frame },
      assetBudget: { maxBytes: 15 * frame, maxReads: 1, writerFrameBytes: frame } }))
    serverReady = true
    const cookie = `${initial.cookieName}=${initial.session}`
    const before = stats(await processOwner.send({ kind: "stats" }), "stats")
    assert.equal(before.connections, 0)
    const denied: readonly Readonly<Record<string, string>>[] = [
      { Origin: initial.origin },
      { Origin: initial.origin, Cookie: `${cookie}; ${cookie}` },
      { Origin: "http://invalid.example", Cookie: cookie },
      { Cookie: cookie },
      { Origin: initial.origin, Cookie: cookie, Host: "invalid.example" },
    ]
    for (const headers of denied) assert.equal(await accepted(initial.origin, headers), false)
    assert.equal(stats(await processOwner.send({ kind: "stats" }), "stats").connections, before.connections)
    const engine = process.env["EF_KIT_BROWSER"]
    if (engine !== undefined && engine !== "firefox" && engine !== "webkit") throw new Error("unknown-fixture-browser")
    browser = engine === "firefox" ? await firefox.launch({ headless: true })
      : engine === "webkit" ? await webkit.launch({ headless: true })
      : await chromium.launch({ headless: true, chromiumSandbox: true })

    const normal = await newPage(browser, initial.origin, initial.cookieName, initial.session)
    try {
      await normal.page.evaluate(() => window.__w1.start())
      await normal.page.getByRole("region", { name: "Desk contribution" }).waitFor()
      await normal.page.getByRole("button", { name: "Create Desk note" }).waitFor()
      const approved = normal.page.getByRole("img", { name: "Approved fixture badge" })
      await approved.waitFor()
      assert.match((await approved.getAttribute("src")) ?? "", /^data:image\/gif;base64,/u)
      const refused = normal.page.getByRole("img", { name: "Unapproved fixture image" })
      await refused.waitFor()
      assert.equal(await refused.getAttribute("src"), null)
      const shown = await normal.page.evaluate(() => window.__w1.snapshot())
      assert.equal(shown.verified, 1); assert.equal(shown.mounts, 1); assert.deepEqual(shown.failures, [])
      assert.equal(shown.images, 1)
      const observed = stats(await processOwner.send({ kind: "stats" }), "stats")
      assert.ok(observed.connections > 0, "the authenticated same-origin browser must reach the real Area")
      assert.ok(observed.reads > 0, "the real Notes PluginFiles.read must supply the web bytes")
      await normal.page.evaluate(() => window.__w1.close())
      const closed = await normal.page.evaluate(() => window.__w1.snapshot())
      assert.equal(closed.children, 0); assert.ok(closed.grants.retained > 0, "module custody stays with the live realm")
      assert.equal(closed.images, 0)
    } finally { await normal.context.close() }

    const lateLoad = await newPage(browser, initial.origin, initial.cookieName, initial.session)
    try {
      await lateLoad.page.evaluate(() => { window.__w1.holdLoad(); return window.__w1.start() })
      await lateLoad.page.evaluate(() => window.__w1.waitLoad())
      await lateLoad.page.evaluate(() => window.__w1.advance(10_000))
      assert.deepEqual((await lateLoad.page.evaluate(() => window.__w1.snapshot())).failures, ["timeout"])
      await lateLoad.page.evaluate(async () => { window.__w1.releaseLoad(); await window.__w1.waitLoadFinished(); await Promise.resolve(); await Promise.resolve() })
      const observed = await lateLoad.page.evaluate(() => window.__w1.snapshot())
      assert.equal(observed.verified, 1); assert.equal(observed.mounts, 0); assert.equal(observed.children, 0)
      assert.ok(observed.grants.retained > 0)
      await lateLoad.page.evaluate(() => window.__w1.close())
    } finally { await lateLoad.context.close() }

    const lateMount = await newPage(browser, initial.origin, initial.cookieName, initial.session)
    try {
      await lateMount.page.evaluate(() => { window.__w1.holdLoad(); window.__w1.holdMount(); return window.__w1.start() })
      await lateMount.page.evaluate(() => window.__w1.waitLoad())
      await lateMount.page.evaluate(() => window.__w1.advance(9_999))
      await lateMount.page.evaluate(() => { window.__w1.releaseLoad() })
      await lateMount.page.evaluate(() => window.__w1.waitMount())
      await lateMount.page.evaluate(() => window.__w1.advance(9_999))
      assert.deepEqual((await lateMount.page.evaluate(() => window.__w1.snapshot())).failures, [])
      await lateMount.page.evaluate(() => window.__w1.advance(1))
      assert.deepEqual((await lateMount.page.evaluate(() => window.__w1.snapshot())).failures, ["timeout"])
      assert.equal((await lateMount.page.evaluate(() => window.__w1.snapshot())).children, 0)
      await lateMount.page.evaluate(async () => { window.__w1.releaseMount(); await window.__w1.waitCleanup() })
      const observed = await lateMount.page.evaluate(() => window.__w1.snapshot())
      assert.equal(observed.cleanups, 1); assert.equal(observed.children, 0); assert.ok(observed.grants.retained > 0)
      await lateMount.page.evaluate(() => window.__w1.close())
    } finally { await lateMount.context.close() }

    await browser.close(); browser = undefined
    const final = stats(await processOwner.send({ kind: "close" }), "closed")
    assert.ok(final.reads >= 3); assert.equal(final.active, 0); assert.equal(final.bytes, 0)
    await processOwner.close(); processOwner = undefined
    released = true
  } finally {
    if (browser !== undefined) await browser.close()
    if (processOwner !== undefined && serverReady) {
      try { await processOwner.send({ kind: "close" }); await processOwner.close(); processOwner = undefined }
      catch { /* retain process and data on uncertain cleanup */ }
    }
    if (released) { await rm(data, { recursive: true }); await installed.dispose() }
    else process.stderr.write(`Retained I8b fixture data: ${data}\n`)
  }
})
