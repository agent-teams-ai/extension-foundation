import assert from "node:assert/strict";
import { once } from "node:events";
import { readdir } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { app, BrowserWindow, ipcMain, type IpcMainInvokeEvent } from "electron";
import { createPublicationReceiver, type PublicationInputs } from "../remote-consumer.js";
import type { PublicationChannel, PublicationReply, RefusalReason, RendererCall } from "./contracts.js";

// Electron main is ordinary Node ESM under the external consumer's type:module.
// Renderer sandbox/context checks follow the exact v45.5.0 security/ESM docs.
app.enableSandbox();
app.disableHardwareAcceleration();
app.on("window-all-closed", () => { /* Close evidence is emitted before normal app.quit(). */ });

const channel: PublicationChannel = "ef-qualification:publish";
const output = fileURLToPath(new URL(".", import.meta.url));
const html = join(output, "index.html");
const expectedUrl = pathToFileURL(html).href;
const witness = { evaluations: 0, effects: 0 };
Object.assign(globalThis, { efArtifactWitness: witness });

function createWindow(show: boolean): BrowserWindow {
  const window = new BrowserWindow({
    width: 640, height: 360, show,
    webPreferences: {
      preload: join(output, "preload.cjs"), sandbox: true, contextIsolation: true,
      nodeIntegration: false, nodeIntegrationInWorker: false, nodeIntegrationInSubFrames: false,
      webviewTag: false, webSecurity: true, backgroundThrottling: false,
    },
  });
  window.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  window.webContents.on("will-navigate", event => { event.preventDefault(); });
  window.webContents.on("will-frame-navigate", event => { event.preventDefault(); });
  window.webContents.session.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
  window.webContents.session.setPermissionCheckHandler(() => false);
  return window;
}

async function renderer(window: BrowserWindow, call: RendererCall): Promise<unknown> {
  // Only a typed fixture-function invocation crosses this TEST transport.
  const invocation = "window.desktopFixture[" + JSON.stringify(call.method) + "](..." + JSON.stringify(call.args) + ")";
  const result: unknown = await window.webContents.executeJavaScript(invocation, true);
  return result;
}

async function qualify(inputs: PublicationInputs, userDataRoot: string): Promise<void> {
  app.setPath("userData", userDataRoot);
  assert.equal(process.platform, "linux");
  assert.equal(process.arch, "x64");
  assert.equal(process.versions.electron, "45.5.0");
  assert.equal(process.versions.node, "24.22.3");
  for (const flag of ["no-sandbox", "disable-setuid-sandbox", "disable-gpu-sandbox"]) {
    assert.equal(app.commandLine.hasSwitch(flag), false, "The selected Desktop profile requires its real sandbox");
  }
  console.log("EF_ELECTRON_PHASE await-ready");
  await app.whenReady();
  console.log("EF_ELECTRON_PHASE ready");

  let authorized = true;
  let receiverAuthorityCalls = 0;
  const receiver = await createPublicationReceiver(inputs, () => {
    receiverAuthorityCalls++;
    return authorized;
  });
  assert.deepEqual(witness, { evaluations: 1, effects: 0 });
  assert.equal(receiver.facts.digest, inputs.good.digest);
  assert.equal(receiver.facts.publisherKeyDigest, inputs.good.trustedPublisher.keyDigest);
  assert.equal(receiver.facts.scope, "example/publishing");

  const mainWindow = createWindow(true);
  const otherWindow = createWindow(false);
  const refusals: Record<RefusalReason, number> = {
    sender: 0, argument: 0, "authority-before": 0, "authority-after": 0,
  };
  let barrier: { readonly entered: () => void; readonly open: Promise<void> } | undefined;
  const deny = (reason: RefusalReason): PublicationReply => {
    refusals[reason]++;
    return { ok: false, reason };
  };
  const validSender = (event: IpcMainInvokeEvent): boolean => {
    try {
      return !mainWindow.isDestroyed() && !event.sender.isDestroyed() &&
        event.sender === mainWindow.webContents &&
        event.senderFrame !== null && event.senderFrame === mainWindow.webContents.mainFrame &&
        event.senderFrame.url === expectedUrl && event.sender.getURL() === expectedUrl;
    } catch { return false; }
  };
  ipcMain.handle(channel, async (event, title: unknown): Promise<PublicationReply> => {
    if (!validSender(event)) return deny("sender");
    if (typeof title !== "string" || title.length > 200 || title.trim().length === 0) return deny("argument");
    if (!authorized) return deny("authority-before");
    const current = barrier;
    barrier = undefined;
    current?.entered();
    await (current?.open ?? Promise.resolve());
    if (!validSender(event)) return deny("sender");
    if (!authorized) return deny("authority-after");
    // The receiver rechecks current authority immediately before the actual plugin effect.
    return { ok: true, value: receiver.publish(title) };
  });

  await Promise.all([mainWindow.loadFile(html), otherWindow.loadFile(html)]);
  console.log("EF_ELECTRON_PHASE windows-loaded");
  const initialState = {
    visibleResult: "Ready", buttonLabel: "Publish", bridgeKeys: ["environment", "publish"],
    hasNodeRequire: false, hasNodeProcess: false,
    environment: { sandboxed: true, contextIsolated: true, processType: "renderer", electron: "45.5.0", node: "24.22.3" },
  };
  assert.deepEqual(await renderer(mainWindow, { method: "state", args: [] }), initialState);
  assert.deepEqual(await renderer(otherWindow, { method: "state", args: [] }), initialState);
  const result = await renderer(mainWindow, { method: "clickPublish", args: [] });
  assert.deepEqual(result, { ok: true, value: { title: "Desktop Review", slug: "desktop-review" } });
  const visibleState = { ...initialState, visibleResult: "Published Desktop Review as desktop-review" };
  assert.deepEqual(await renderer(mainWindow, { method: "state", args: [] }), visibleState);
  assert.deepEqual(witness, { evaluations: 1, effects: 1 });

  console.log("EF_ELECTRON_PHASE positive-effect");

  // Same URL and sandbox flags, different actual WebContents: URL-only fencing is insufficient.
  assert.deepEqual(await renderer(otherWindow, { method: "retained", args: ["Wrong Sender"] }),
    { ok: false, reason: "sender" });
  assert.deepEqual(await renderer(mainWindow, { method: "wrongArgument", args: [] }),
    { ok: false, reason: "argument" });
  authorized = false;
  assert.deepEqual(await renderer(mainWindow, { method: "retained", args: ["After Revocation"] }),
    { ok: false, reason: "authority-before" });

  authorized = true;
  const entered = Promise.withResolvers<void>();
  const released = Promise.withResolvers<void>();
  barrier = { entered: () => entered.resolve(), open: released.promise };
  const pending = renderer(mainWindow, { method: "retained", args: ["During Await"] });
  await entered.promise;
  assert.deepEqual(witness, { evaluations: 1, effects: 1 });
  authorized = false;
  released.resolve();
  assert.deepEqual(await pending, { ok: false, reason: "authority-after" });
  assert.deepEqual(witness, { evaluations: 1, effects: 1 });
  assert.deepEqual(refusals, { sender: 1, argument: 1, "authority-before": 1, "authority-after": 1 });
  assert.equal(receiverAuthorityCalls, 2);
  console.log("EF_ELECTRON_PHASE refusals-verified");
  assert.deepEqual(await renderer(mainWindow, { method: "state", args: [] }), visibleState);
  assert.deepEqual(await readdir(inputs.stagingRoot), []);

  const rendererProcessIds = [...new Set([mainWindow.webContents.getOSProcessId(), otherWindow.webContents.getOSProcessId()])];
  assert.ok(rendererProcessIds.length >= 1 && rendererProcessIds.every(pid => pid > 0 && pid !== process.pid));
  for (const window of [otherWindow, mainWindow]) {
    const closed = once(window, "closed");
    window.close();
    await closed;
    assert.equal(window.isDestroyed(), true);
  }
  ipcMain.removeHandler(channel);
  console.log("EF_ELECTRON_PHASE windows-closed");
  const message = "EF_ELECTRON_RESULT " + JSON.stringify({
    pid: process.pid, rendererProcessIds, versions: process.versions, result, visibleState, refusals,
    witness, receiverAuthorityCalls, facts: receiver.facts, closedWindows: 2,
    resolved: import.meta.resolve("@extension-foundation/node-artifact"),
  }) + "\n";
  await new Promise<void>((resolve, reject) => {
    process.stdout.write(message, error => { if (error) reject(error); else resolve(); });
  });
  app.quit();
}

export function runElectronQualification(inputs: PublicationInputs, userDataRoot: string): void {
  // Electron emits ready after the ESM entry resolves. Own the async journey
  // here; awaiting it at the entry's top level would block app.whenReady().
  void qualify(inputs, userDataRoot).catch(error => {
    console.error("EF_ELECTRON_FAILURE", error);
    for (const window of BrowserWindow.getAllWindows()) window.destroy();
    app.exit(1);
  });
}
