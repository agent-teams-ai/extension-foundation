import { spawn } from "node:child_process";
import { webcrypto } from "node:crypto";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath, pathToFileURL } from "node:url";
import { app, BrowserWindow, ipcMain, Menu, net, protocol, session as electronSession } from "electron";
import { Type } from "typebox";
import { Value } from "typebox/value";
import { relayChildFrame } from "./child-frame.js";
import { notesDocument, notesResource, sameNotesDocument } from "./app-origin.js";
import { ClaimError, createClaimBroker } from "./claim-broker.js";
import { claimLimits } from "./claim-config.js";
import { c33ChildEntry, c33WindowProjects } from "./c33-config.js";
import { transportRequest } from "./transport-request.js";
import { desktopLaunchInputs } from "./launch-input.js";

const session = Type.Integer({ minimum: 1, maximum: Number.MAX_SAFE_INTEGER });
const closed = { additionalProperties: false };
const moduleRequest = Type.Union([
  Type.Object({ kind: Type.Literal("open"), session, request: session,
    from: Type.Object({ reference: Type.String({ minLength: 1, maxLength: 200 }) }, closed),
    view: Type.Integer({ minimum: 0, maximum: Number.MAX_SAFE_INTEGER }) }, closed),
  Type.Object({ kind: Type.Literal("close"), session, request: session }, closed),
]);
interface Attachment {
  readonly window: BrowserWindow; readonly session: number; readonly id: number;
  readonly modules: Map<number, { readonly close: () => void }>; lastModuleRequest: number;
}
const attachments = new Map<number, Attachment>();
const windows = new Set<BrowserWindow>();
const sequences = new WeakMap<BrowserWindow, { last: number; readonly project?: "P7" | "P8" }>();
const directory = fileURLToPath(new URL(".", import.meta.url));
protocol.registerSchemesAsPrivileged([{ scheme: "notes", privileges: { standard: true, secure: true } }]);
let windowSequence = 0;
const { node, data } = desktopLaunchInputs(process.env);
if (process.env["ELECTRON_RUN_AS_NODE"] !== undefined) throw new Error("electron-window-required");
app.enableSandbox();
app.disableHardwareAcceleration();
// This is the application-owned interactive process, not a finite tool command.
// One Node binary owns SQLite and the Host for every window; Electron never imports them.
const profile = process.env["EF_NOTES_PROFILE"] ?? "local";
if (profile !== "local" && profile !== "other") throw new Error("notes-profile-invalid");
const launch = { node, data, profile };
const createChild = () => spawn(launch.node, [fileURLToPath(new URL(c33ChildEntry ?? "../../src/main.ts", import.meta.url)), launch.data, "--connections"], { stdio: ["pipe", "pipe", "pipe"], env: { ...process.env, EF_NOTES_PROFILE: launch.profile } });
let child = createChild();
let childEnded = false;
let reconnecting = false;
let quitting = false;
let unavailable = false;
let sequence = 0;
let ending: Promise<void> | undefined;
const failTransport = (): void => {
  if (unavailable) return;
  unavailable = true;
  queueMicrotask(disconnectAll);
};
// This writer remains available to settle already admitted claim control while
// ordinary renderer admission is fenced during reconnect or shutdown.
const sendControl = (value: object): boolean => {
  if (childEnded || child.stdin.writableEnded || child.stdin.writableLength > 2097152) return false;
  try { child.stdin.write(JSON.stringify(value) + "\n"); return true; }
  catch { failTransport(); return false; }
};
const send = (value: object): boolean => {
  if (childEnded || unavailable || child.stdin.writableEnded) return false;
  if (child.stdin.writableLength > 2097152) {
    failTransport(); endWhenDrained(); return false;
  }
  try { child.stdin.write(JSON.stringify(value) + "\n"); return true; }
  catch { failTransport(); endWhenDrained(); return false; }
};
const claimBroker = claimLimits === undefined ? undefined : createClaimBroker(claimLimits, sendControl, webcrypto.subtle);
const endWhenDrained = (): void => {
  if (ending !== undefined) return;
  const owned = child;
  ending = (async () => {
    await (claimBroker?.drain() ?? Promise.resolve());
    if (owned === child && !childEnded && !owned.stdin.writableEnded) owned.stdin.end();
  })();
  void ending.catch(() => { unavailable = true; });
};
const disconnectAll = (): void => {
  for (const attachment of attachments.values()) {
    for (const module of attachment.modules.values()) module.close();
    claimBroker?.disconnect(attachment.id);
    if (!attachment.window.isDestroyed()) attachment.window.webContents.send("notes:frame", { kind: "closed", session: attachment.session });
  }
  attachments.clear();
};
const detach = (attachment: Attachment): void => {
  attachments.delete(attachment.id);
  for (const module of attachment.modules.values()) module.close();
  attachment.modules.clear(); claimBroker?.disconnect(attachment.id);
  send({ kind: "disconnect", connection: attachment.id });
};
const closeWindow = (window: BrowserWindow): void => {
  windows.delete(window);
  for (const attachment of attachments.values()) if (attachment.window === window) detach(attachment);
};
ipcMain.on("notes:transport", (event, value: unknown) => {
  const window = [...windows].find(candidate => !candidate.isDestroyed() && candidate.webContents === event.sender);
  const frame = event.senderFrame;
  if (window === undefined || frame === null || frame.detached || frame !== window.webContents.mainFrame || !sameNotesDocument(frame.url) || !sameNotesDocument(event.sender.getURL())) return;
  if (!Value.Check(transportRequest, value)) return;
  if (reconnecting || childEnded || quitting || unavailable) {
    if (unavailable || (reconnecting && (claimBroker?.pending() ?? 0) > 0)) window.webContents.send("notes:frame", { kind: "message", session: value.session,
      text: JSON.stringify({ kind: "application", value: { kind: "unavailable", code: "cleanup-not-settled" } }) });
    window.webContents.send("notes:frame", { kind: "closed", session: value.session });
    return;
  }
  const existing = [...attachments.values()].find(attachment => attachment.window === window && attachment.session === value.session);
  if (value.kind === "close") { if (existing !== undefined) detach(existing); return; }
  if (value.kind === "message") {
    if (existing !== undefined && new TextEncoder().encode(value.text).byteLength <= 1048576) send({ kind: "message", connection: existing.id, text: value.text });
    return;
  }
  const owner = sequences.get(window);
  if (owner === undefined || value.session <= owner.last || [...attachments.values()].some(attachment => attachment.window === window)) return;
  owner.last = value.session;
  const attachment: Attachment = { window, session: value.session, id: ++sequence, modules: new Map(), lastModuleRequest: 0 };
  attachments.set(attachment.id, attachment);
  // Only the native window owner selects a TEST candidate; renderer IPC never carries it.
  send({ kind: "connect", connection: attachment.id, ...(owner.project === undefined ? {} : { project: owner.project }) });
});

ipcMain.on("notes:module", (event, value: unknown) => {
  const window = [...windows].find(candidate => !candidate.isDestroyed() && candidate.webContents === event.sender);
  const frame = event.senderFrame;
  if (window === undefined || frame === null || frame.detached || frame !== window.webContents.mainFrame || !sameNotesDocument(frame.url) || !sameNotesDocument(event.sender.getURL())) return;
  if (!Value.Check(moduleRequest, value)) return;
  const attachment = [...attachments.values()].find(item => item.window === window && item.session === value.session);
  if (attachment === undefined) return;
  if (value.kind === "close") { attachment.modules.get(value.request)?.close(); attachment.modules.delete(value.request); return; }
  if (value.request <= attachment.lastModuleRequest) return;
  attachment.lastModuleRequest = value.request;
  const reply = (url?: string, error?: unknown): void => {
    if (attachments.get(attachment.id) !== attachment || window.isDestroyed()) return;
    window.webContents.send("notes:module", { session: attachment.session, request: value.request,
      ...(url === undefined ? { kind: "refused", code: error instanceof ClaimError ? error.code : "unavailable",
        retry: error instanceof ClaimError ? error.retry : "never" } : { kind: "url", url }) });
  };
  if (claimBroker === undefined) { reply(); return; }
  try {
    const module = claimBroker.open(attachment.id, value.from, value.view);
    attachment.modules.set(value.request, module);
    void module.url.then(url => {
      if (attachment.modules.get(value.request) !== module) { module.close(); return; }
      reply(url);
    }, error => { attachment.modules.delete(value.request); reply(undefined, error); });
  } catch (error) { reply(undefined, error); }
});
ipcMain.handle("notes:module-policy", event => {
  const window = [...windows].find(candidate => !candidate.isDestroyed() && candidate.webContents === event.sender);
  const frame = event.senderFrame;
  if (window === undefined || frame === null || frame.detached || frame !== window.webContents.mainFrame || !sameNotesDocument(frame.url) || !sameNotesDocument(event.sender.getURL())) return null;
  if (claimLimits === undefined) return null;
  const { fixture, clientBytes, clientTransfers, pageBytes, pageCharge } = claimLimits;
  return { fixture, clientBytes, clientTransfers, pageBytes, pageCharge };
});

function observeChild(owned: typeof child): void {
owned.stderr.pipe(process.stderr);
owned.stdin.on("error", () => { if (owned === child) disconnectAll(); });
createInterface({ input: owned.stdout }).on("line", text => {
  if (owned !== child) return;
  if (claimBroker !== undefined) {
    let message: unknown;
    try { message = JSON.parse(text); } catch { return; }
    if (claimBroker.message(message)) {
      // The only configured claimant is the installed TEST fixture. Report sizes,
      // never the opaque claim or frame contents. This is not IPC retirement.
      if (claimLimits !== undefined && typeof message === "object" && message !== null &&
          "kind" in message && message.kind === "claim-frame" && "text" in message && typeof message.text === "string") {
        let kind: unknown;
        try { const frame: unknown = JSON.parse(message.text); if (typeof frame === "object" && frame !== null && "kind" in frame) kind = frame.kind; } catch { /* malformed frame */ }
        if (kind === "asset-frame" || kind === "asset-complete") process.stderr.write(`notes-i8b-frame ${JSON.stringify({
          fixture: claimLimits.fixture, connection: "connection" in message ? message.connection : undefined, kind, encodedTextBytes: Buffer.byteLength(message.text), ...claimBroker.usage(), pending: claimBroker.pending(),
        })}\n`);
      }
      return;
    }
  }
  relayChildFrame(text, (id, frame) => {
    const attachment = attachments.get(id);
    if (attachment === undefined) return;
    if (frame === undefined) attachments.delete(id);
    if (!attachment.window.isDestroyed()) attachment.window.webContents.send("notes:frame", frame === undefined
      ? { kind: "closed", session: attachment.session } : { kind: "message", session: attachment.session, text: frame });
  });
});
owned.on("error", () => { if (owned === child) { childEnded = true; unavailable = true; disconnectAll(); } });
owned.on("exit", code => {
  if (owned !== child) return;
  childEnded = true;
  disconnectAll();
  if (quitting || windows.size === 0) { app.exit((claimBroker?.pending() ?? 0) > 0 ? 1 : code ?? 1); return; }
  if (reconnecting && code === 0) {
    if ((claimBroker?.pending() ?? 0) > 0) { reconnecting = false; unavailable = true; return; }
    claimBroker?.resume(); ending = undefined;
    reconnecting = false; unavailable = false; childEnded = false;
    child = createChild(); observeChild(child);
  } else { reconnecting = false; unavailable = true; }
});
}
observeChild(child);
app.on("window-all-closed", () => { quitting = true; if (childEnded) app.quit(); else endWhenDrained(); });
app.on("before-quit", event => {
  quitting = true;
  if (childEnded) {
    if ((claimBroker?.pending() ?? 0) > 0) { event.preventDefault(); app.exit(1); }
    return;
  }
  event.preventDefault();
  for (const window of windows) window.close();
  endWhenDrained();
});

async function createWindow(): Promise<void> {
  const ordinal = ++windowSequence;
  const project = c33WindowProjects?.at(ordinal - 1);
  if (c33WindowProjects !== undefined && project === undefined) throw new Error("notes-test-project-unconfigured");
  const ownedSession = electronSession.fromPartition(`notes-window-${ordinal}`);
  ownedSession.protocol.handle("notes", request => {
    const resource = notesResource(request.method, request.url);
    if (resource !== undefined) return net.fetch(pathToFileURL(join(directory, resource)).href);
    if (request.method !== "GET" || claimBroker === undefined) return new Response(null, { status: 404 });
    const attachment = [...attachments.values()].find(item => item.window.webContents.session === ownedSession);
    const response = attachment === undefined ? undefined : claimBroker.read(attachment.id, request.url);
    return response?.catch(() => new Response(null, { status: 404 })) ?? new Response(null, { status: 404 });
  });
  let window: BrowserWindow;
  try {
    window = new BrowserWindow({ width: 1000, height: 720, webPreferences: {
      session: ownedSession, preload: join(directory, "preload.cjs"), sandbox: true, contextIsolation: true,
      nodeIntegration: false, nodeIntegrationInWorker: false, nodeIntegrationInSubFrames: false, webviewTag: false, webSecurity: true,
    } });
  } catch (error) {
    try { ownedSession.protocol.unhandle("notes"); }
    catch (cleanup) { throw new AggregateError([error, cleanup], "notes-window-cleanup-failed"); }
    throw error;
  }
  window.on("closed", () => { try { ownedSession.protocol.unhandle("notes"); } finally { closeWindow(window); } });
  try {
    windows.add(window);
    sequences.set(window, { last: 0, ...(project === undefined ? {} : { project }) });
    window.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    window.webContents.on("will-navigate", event => { event.preventDefault(); });
    window.webContents.on("will-frame-navigate", event => { event.preventDefault(); });
    window.webContents.session.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
    window.webContents.session.setPermissionCheckHandler(() => false);
    await window.loadURL(notesDocument);
  } catch (error) {
    try { window.destroy(); } catch (cleanup) { throw new AggregateError([error, cleanup], "notes-window-cleanup-failed"); }
    throw error;
  }
}
void app.whenReady().then(async () => {
  Menu.setApplicationMenu(Menu.buildFromTemplate([{ label: "Notes", submenu: [
    { label: "New Notes window", accelerator: "CmdOrCtrl+Shift+N", click: () => { void createWindow().catch(() => app.quit()); } },
    { label: "Reconnect Notes service", accelerator: "CmdOrCtrl+Shift+R", click: () => {
      if (reconnecting || quitting || unavailable) return;
      reconnecting = true; disconnectAll(); endWhenDrained();
    } }, { role: "quit" },
  ] }]));
  await createWindow();
}).catch(() => { quitting = true; for (const window of windows) window.close(); endWhenDrained(); });
