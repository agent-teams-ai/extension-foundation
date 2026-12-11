// Sandboxed Electron preload requires CommonJS; this .cts emits .cjs.
// Official host requirement: electron/electron v45.5.0 docs/tutorial/esm.md.
import { contextBridge, ipcRenderer } from "electron";
import type { PublicationBridge, PublicationChannel, PublicationReply, RefusalReason } from "./contracts.js"
  with { "resolution-mode": "import" };

const channel: PublicationChannel = "ef-qualification:publish";
const reasons: readonly RefusalReason[] = ["sender", "argument", "authority-before", "authority-after"];
const record = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

function reply(value: unknown): PublicationReply {
  if (record(value) && value.ok === true && record(value.value) &&
    typeof value.value.title === "string" && typeof value.value.slug === "string") {
    return { ok: true, value: { title: value.value.title, slug: value.value.slug } };
  }
  if (record(value) && value.ok === false) {
    const reason = reasons.find(candidate => candidate === value.reason);
    if (reason !== undefined) return { ok: false, reason };
  }
  throw new Error("Invalid publication reply");
}

const bridge: PublicationBridge = Object.freeze({
  environment: Object.freeze({
    sandboxed: process.sandboxed === true,
    contextIsolated: process.contextIsolated === true,
    processType: process.type,
    electron: process.versions.electron ?? "",
    node: process.versions.node,
  }),
  publish: async (title: unknown): Promise<PublicationReply> => {
    const result: unknown = await ipcRenderer.invoke(channel, title);
    return reply(result);
  },
});
contextBridge.exposeInMainWorld("publication", bridge);
