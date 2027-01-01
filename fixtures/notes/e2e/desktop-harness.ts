import assert from "node:assert/strict";
import { once } from "node:events";
import { isAbsolute, join } from "node:path";
import { _electron, errors, type ElectronApplication, type Page } from "playwright";
import { sameNotesDocument } from "../desktop/app-origin.ts";
import { desktopDocument, rendererUrlState } from "./desktop-document.ts";

const live = new Set<ElectronApplication>();
export const desktopsClosed = (): boolean => live.size === 0;

/** Uses only an already installed application and the operator's qualified binary.
 * No download, sandbox bypass, alternate Host or permission override is provided.
 */
export async function openDesktop(application: string, data: string, profile: "local" | "other" = "local", observeI8b = false): Promise<{
  readonly window: Page;
  readonly close: () => Promise<void>;
  readonly newWindow: () => Promise<Page>;
  readonly reconnect: () => Promise<void>;
  readonly i8bReceipts: () => readonly { readonly kind: string; readonly value: unknown }[];
}> {
  const executablePath = process.env["EF_ELECTRON_PATH"];
  assert.ok(executablePath !== undefined && isAbsolute(executablePath), "select the qualified Electron executable");
  assert.ok(isAbsolute(application) && isAbsolute(data));
  assert.equal(process.env["ELECTRON_RUN_AS_NODE"], undefined);
  if (process.platform === "linux") {
    assert.notEqual(process.getuid?.(), 0, "the official sandbox profile launches as a nonroot user");
    assert.ok(process.env["DISPLAY"], "use the operator-selected Xvfb display");
  }
  for (const name of ["NOTES_APP", "NOTES_KILL", "NOTES_FAULT", "NOTES_ALLOW"]) {
    assert.equal(process.env[name], undefined, `desktop journey requires ordinary application policy: ${name}`);
  }
  const environment = Object.fromEntries(Object.entries(process.env)
    .filter((entry): entry is [string, string] => entry[1] !== undefined &&
      !["EF_NOTES_NODE_PATH", "EF_NOTES_DATA_PATH"].includes(entry[0].toUpperCase())));
  const document = await desktopDocument(application);
  const app = await _electron.launch({ executablePath, chromiumSandbox: true,
    args: [join(document.root, "desktop/out/main.js")], cwd: document.root,
    env: { ...environment, EF_NOTES_NODE_PATH: process.execPath, EF_NOTES_DATA_PATH: data, EF_NOTES_PROFILE: profile }, timeout: 30_000 });
  live.add(app);
  const child = app.process();
  const ended = once(child, "exit");
  const receipts: { kind: string; value: unknown }[] = [];
  let receiptError: Error | undefined;
  let stderrEnded: Promise<unknown> | undefined;
  if (observeI8b) {
    assert.ok(child.stderr !== null, "the owned Electron process must expose stderr");
    let line = "";
    stderrEnded = once(child.stderr, "end");
    child.stderr.setEncoding("utf8");
    child.stderr.on("data", (chunk: string) => {
      for (const character of chunk) {
        if (character !== "\n") { if (line.length < 4096) line += character; continue; }
        const found = /^(notes-i8b-(?:read|frame)) (.*)$/u.exec(line);
        line = "";
        if (found === null) continue;
        try {
          if (receipts.length >= 128) throw new Error("notes-i8b-receipts-overflow");
          receipts.push({ kind: found[1]!, value: JSON.parse(found[2]!) as unknown });
        } catch { receiptError = new Error("notes-i8b-receipt-invalid"); }
      }
    });
  }
  // The real main waits for its sole external Node Host before exiting normally.
  // Failure retains this owner in live, so callers do not erase active data.
  const close = async (): Promise<void> => {
    if (!live.has(app)) return;
    const closed = app.waitForEvent("close", { timeout: 30_000 });
    await app.evaluate(({ BrowserWindow }) => {
      for (const window of BrowserWindow.getAllWindows()) window.close();
    });
    await closed;
    const [code, signal] = await ended;
    await stderrEnded;
    if (receiptError !== undefined) throw receiptError;
    assert.equal(signal, null, "normal window close must drain the external Node Host");
    assert.equal(code, 0, "desktop or Host cleanup failed");
    live.delete(app);
  };
  try {
    const window = await app.firstWindow();
    try {
      await window.waitForURL(url => rendererUrlState(url.href, document.url) === "expected", { timeout: 30_000 });
    } catch (error) {
      if (!(error instanceof errors.TimeoutError)) { throw error; }
      error.name = rendererUrlState(window.url(), document.url) === "pending"
        ? "notes-renderer-url-not-settled" : "notes-renderer-url-unexpected";
      throw error;
    }
    const runtime = await app.evaluate(() => ({ electron: process.versions.electron,
      platform: process.platform, arch: process.arch }));
    assert.deepEqual(runtime, { electron: "45.5.0", platform: process.platform, arch: process.arch });
    const inputs = await app.evaluate(() => ({ node: process.env["EF_NOTES_NODE_PATH"], data: process.env["EF_NOTES_DATA_PATH"] }));
    assert.deepEqual(inputs, { node: process.execPath, data });
    const isolation = await app.evaluate(({ BrowserWindow, app: electron }) => ({
      noSandbox: electron.commandLine.hasSwitch("no-sandbox"),
      windows: BrowserWindow.getAllWindows().map(one => ({
        url: one.webContents.getURL(),
        renderer: one.webContents.getOSProcessId(),
      })),
    }));
    assert.equal(isolation.noSandbox, false);
    assert.equal(isolation.windows.length, 1);
    const rendererUrl = isolation.windows[0]?.url;
    assert.ok(rendererUrl !== undefined && sameNotesDocument(rendererUrl));
    assert.ok(sameNotesDocument(window.url()));
    assert.ok((isolation.windows[0]?.renderer ?? 0) > 0);
    // The actual preload checks process.sandboxed/contextIsolated before exposing
    // notes. Its bridge requires those startup guards to pass; the main world
    // must still have neither Node global.
    assert.deepEqual(await window.evaluate(() => {
      const bridge: unknown = Reflect.get(globalThis, "notes");
      return { require: typeof Reflect.get(globalThis, "require"),
        process: typeof Reflect.get(globalThis, "process"),
        transport: bridge !== null && typeof bridge === "object" && "open" in bridge && typeof bridge.open === "function" };
    }), { require: "undefined", process: "undefined", transport: true });
    await window.getByRole("status").filter({ hasText: "Connection: open" }).waitFor();
    const menuCommand = async (label: string): Promise<void> => {
      await app.evaluate(({ BrowserWindow, Menu }, name) => {
        const items = Menu.getApplicationMenu()?.items.flatMap(item => item.submenu?.items ?? [])
          .filter(item => item.label === name) ?? [];
        const focused = BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0];
        const item = items[0];
        if (items.length !== 1 || item === undefined || focused === undefined) { throw new Error("notes-menu-command-required"); }
        item.click({}, focused, focused.webContents);
      }, label);
    };
    return { window, close, i8bReceipts: () => receipts.slice(),
      newWindow: async () => {
        const opened = app.waitForEvent("window", { timeout: 30_000 });
        await menuCommand("New Notes window");
        const next = await opened;
        await next.getByRole("status").filter({ hasText: "Connection: open" }).waitFor();
        return next;
      },
      reconnect: async () => {
        const offline = window.getByText("Waiting for fresh authorization", { exact: true }).waitFor();
        await menuCommand("Reconnect Notes service");
        await offline;
        await window.getByRole("status").filter({ hasText: "Connection: open" }).waitFor();
      },
    };
  } catch (error) {
    await close();
    throw error;
  }
}
