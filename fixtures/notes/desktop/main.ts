import { spawn } from "node:child_process";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath, pathToFileURL } from "node:url";
import { app, BrowserWindow, ipcMain, Menu, net, protocol, session as electronSession } from "electron";
import { Type } from "typebox";
import { Value } from "typebox/value";
import { relayChildFrame } from "./child-frame.js";
import { notesDocument, notesResource, sameNotesDocument } from "./app-origin.js";
import { desktopLaunchInputs } from "./launch-input.js";

const session = Type.Integer({ minimum: 1, maximum: Number.MAX_SAFE_INTEGER });
const closed = { additionalProperties: false };
const request = Type.Union([
  Type.Object({ kind: Type.Literal("open"), session }, closed),
  Type.Object({ kind: Type.Literal("close"), session }, closed),
  Type.Object({ kind: Type.Literal("message"), session, text: Type.String({ maxLength: 1048576 }) }, closed),
]);
interface Attachment { readonly window: BrowserWindow; readonly session: number; readonly id: number }
const attachments = new Map<number, Attachment>();
const windows = new Set<BrowserWindow>();
const sequences = new WeakMap<BrowserWindow, number>();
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
const createChild = () => spawn(launch.node, [fileURLToPath(new URL("../../src/main.ts", import.meta.url)), launch.data, "--connections"], { stdio: ["pipe", "pipe", "pipe"], env: { ...process.env, EF_NOTES_PROFILE: launch.profile } });
let child = createChild();
let childEnded = false;
let reconnecting = false;
let quitting = false;
let unavailable = false;
let sequence = 0;
const send = (value: object): void => {
  if (childEnded || child.stdin.writableEnded) return;
  if (child.stdin.writableLength > 2097152) {
    unavailable = true; disconnectAll(); child.stdin.end(); return;
  }
  child.stdin.write(JSON.stringify(value) + "\n");
};
const disconnectAll = (): void => {
  for (const attachment of attachments.values()) if (!attachment.window.isDestroyed()) attachment.window.webContents.send("notes:frame", { kind: "closed", session: attachment.session });
  attachments.clear();
};
const detach = (attachment: Attachment): void => {
  attachments.delete(attachment.id);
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
  if (!Value.Check(request, value)) return;
  if (reconnecting || childEnded || quitting || unavailable) {
    if (unavailable) window.webContents.send("notes:frame", { kind: "message", session: value.session,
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
  if (value.session <= (sequences.get(window) ?? 0) || [...attachments.values()].some(attachment => attachment.window === window)) return;
  sequences.set(window, value.session);
  const attachment = { window, session: value.session, id: ++sequence };
  attachments.set(attachment.id, attachment);
  send({ kind: "connect", connection: attachment.id });
});

function observeChild(owned: typeof child): void {
owned.stderr.pipe(process.stderr);
owned.stdin.on("error", () => { if (owned === child) disconnectAll(); });
createInterface({ input: owned.stdout }).on("line", text => {
  if (owned !== child) return;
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
  if (quitting || windows.size === 0) { app.exit(code ?? 1); return; }
  if (reconnecting && code === 0) {
    reconnecting = false; unavailable = false; childEnded = false;
    child = createChild(); observeChild(child);
  } else { reconnecting = false; unavailable = true; }
});
}
observeChild(child);
app.on("window-all-closed", () => { quitting = true; if (childEnded) app.quit(); else child.stdin.end(); });
app.on("before-quit", event => {
  quitting = true;
  if (childEnded) return;
  event.preventDefault();
  for (const window of windows) window.close();
  child.stdin.end();
});

async function createWindow(): Promise<void> {
  const ownedSession = electronSession.fromPartition(`notes-window-${++windowSequence}`);
  ownedSession.protocol.handle("notes", request => {
    const resource = notesResource(request.method, request.url);
    return resource === undefined ? new Response(null, { status: 404 })
      : net.fetch(pathToFileURL(join(directory, resource)).href);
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
      reconnecting = true; disconnectAll(); child.stdin.end();
    } }, { role: "quit" },
  ] }]));
  await createWindow();
}).catch(() => { quitting = true; for (const window of windows) window.close(); child.stdin.end(); });
