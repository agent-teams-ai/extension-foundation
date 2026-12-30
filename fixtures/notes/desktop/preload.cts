import electron = require("electron");
import type { Transport } from "@extension-foundation/host/client";

const { contextBridge, ipcRenderer } = electron;

if (process.sandboxed !== true || process.contextIsolated !== true) throw new Error("notes-isolation-required");

let sequence = 0;
let activeSession: number | undefined;
let moduleSequence = 0;
const moduleClosers = new Set<() => void>();
const closeModules = (): void => { for (const close of [...moduleClosers]) close(); };
/** Only the transport crosses the sandbox. No Electron event or Node API escapes. */
const transport: Transport = Object.freeze({
  open: (on: Parameters<Transport["open"]>[0]) => {
    if (activeSession !== undefined) throw new Error("notes-transport-already-open");
    const session = ++sequence;
    activeSession = session;
    let active = true;
    const listener = (_event: unknown, value: unknown): void => {
      if (!active || value === null || typeof value !== "object" || !("session" in value) || value.session !== session || !("kind" in value)) return;
      if (value.kind === "message" && "text" in value && typeof value.text === "string") on.message(value.text);
      else if (value.kind === "closed") {
        active = false; if (activeSession === session) activeSession = undefined;
        closeModules(); ipcRenderer.removeListener("notes:frame", listener); on.closed();
      }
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
        if (activeSession === session) activeSession = undefined;
        closeModules();
        ipcRenderer.removeListener("notes:frame", listener);
        ipcRenderer.send("notes:transport", { kind: "close", session });
      },
    });
  },
});
contextBridge.exposeInMainWorld("notes", transport);

/** Only a request and a one-use URL cross the bridge; Host claims stay in main. */
contextBridge.exposeInMainWorld("notesModules", Object.freeze({
  policy: (): Promise<unknown> => ipcRenderer.invoke("notes:module-policy"),
  open: (input: { readonly from: { readonly reference: string }; readonly view: number }) => {
    const session = activeSession;
    if (session === undefined || moduleSequence >= Number.MAX_SAFE_INTEGER || input === null || typeof input !== "object" ||
        input.from === null || typeof input.from !== "object" || typeof input.from.reference !== "string" ||
        input.from.reference.length === 0 || input.from.reference.length > 200 ||
        !Number.isSafeInteger(input.view) || input.view < 0) throw new Error("notes-module-unavailable");
    const request = ++moduleSequence;
    let active = true;
    let rejectUrl: (error: Error) => void = () => {};
    let listener: (_event: unknown, value: unknown) => void = () => {};
    const url = new Promise<string>((resolve, reject) => {
      rejectUrl = reject;
      listener = (_event, value) => {
        if (!active || value === null || typeof value !== "object" || !("session" in value) || value.session !== session ||
            !("request" in value) || value.request !== request || !("kind" in value)) return;
        ipcRenderer.removeListener("notes:module", listener);
        if (value.kind === "url" && "url" in value && typeof value.url === "string") resolve(value.url);
        else if (value.kind === "refused" && "code" in value && "retry" in value &&
          (value.code === "limited" || value.code === "unavailable" || value.code === "denied") &&
          (value.retry === "never" || value.retry === "later" || value.retry === "after-grant")) {
          reject(Object.assign(new Error("notes-module-refused"), { code: value.code, retry: value.retry }));
        } else reject(new Error("notes-module-unavailable"));
      };
    });
    const close = (): void => {
      if (!active) return;
      active = false; moduleClosers.delete(close); ipcRenderer.removeListener("notes:module", listener);
      rejectUrl(new Error("notes-module-unavailable"));
      ipcRenderer.send("notes:module", { kind: "close", session, request });
    };
    moduleClosers.add(close);
    ipcRenderer.on("notes:module", listener);
    ipcRenderer.send("notes:module", { kind: "open", session, request, from: input.from, view: input.view });
    return Object.freeze({ url, close });
  },
}));
