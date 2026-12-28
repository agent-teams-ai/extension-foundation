import electron = require("electron");
import type { Transport } from "@extension-foundation/host/client";

const { contextBridge, ipcRenderer } = electron;

if (process.sandboxed !== true || process.contextIsolated !== true) throw new Error("notes-isolation-required");

let sequence = 0;
/** Only the transport crosses the sandbox. No Electron event or Node API escapes. */
const transport: Transport = Object.freeze({
  open: (on: Parameters<Transport["open"]>[0]) => {
    const session = ++sequence;
    let active = true;
    const listener = (_event: unknown, value: unknown): void => {
      if (!active || value === null || typeof value !== "object" || !("session" in value) || value.session !== session || !("kind" in value)) return;
      if (value.kind === "message" && "text" in value && typeof value.text === "string") on.message(value.text);
      else if (value.kind === "closed") { active = false; ipcRenderer.removeListener("notes:frame", listener); on.closed(); }
    };
    ipcRenderer.on("notes:frame", listener);
    ipcRenderer.send("notes:transport", { kind: "open", session });
    return Object.freeze({
      send: (text: string): void => {
        if (!active) return;
        if (new TextEncoder().encode(text).byteLength > 1048576) throw new Error("message-too-large");
        ipcRenderer.send("notes:transport", { kind: "message", session, text });
      },
      close: (): void => {
        if (!active) return;
        active = false;
        ipcRenderer.removeListener("notes:frame", listener);
        ipcRenderer.send("notes:transport", { kind: "close", session });
      },
    });
  },
});
contextBridge.exposeInMainWorld("notes", transport);
