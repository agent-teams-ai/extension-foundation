import type { Area, AssetDelivery, CleanupReport, Connection, ConnectionDisplayPolicy, Subject } from "@extension-foundation/host";
import { Type } from "typebox";
import { Value } from "typebox/value";
import type { PageData } from "./page-data.ts";

const id = Type.Integer({ minimum: 1, maximum: Number.MAX_SAFE_INTEGER });
const closed = { additionalProperties: false };
const incoming = Type.Union([
  Type.Object({ kind: Type.Literal("connect"), connection: id }, closed),
  Type.Object({ kind: Type.Literal("message"), connection: id, text: Type.String() }, closed),
  Type.Object({ kind: Type.Literal("disconnect"), connection: id }, closed),
]);
interface Attachment { active: boolean; connection?: Connection; closing?: Promise<void>; pending: string[]; bytes: number; failed?: true }

/** Reserve each ID before opening. Disconnect/EOF revoke it without awaiting authentication. */
export function connectionLines(options: {
  readonly area: Pick<Area, "connect">;
  readonly by: Subject;
  readonly display?: Omit<ConnectionDisplayPolicy, "assets">;
  readonly send: (message: object) => void;
  /** A qualified caller owns admission; Notes owns only the attachment's settled output. */
  readonly assets?: {
    readonly forAttachment: (connection: number) => Pick<AssetDelivery, "acquire" | "onRetired">;
    readonly write: (message: object) => Promise<void>;
  };
}) {
  if (options.display !== undefined && "assets" in options.display) throw new Error("invalid-connection-display");
  const attachments = new Map<number, Attachment>();
  const by = Object.freeze({ ...options.by });
  let last = 0;
  let stopped = false;
  let notes: string | undefined;
  const retire = (key: number, entry: Attachment): void => {
    entry.active = false; entry.pending = []; entry.bytes = 0;
    if (entry.connection === undefined || entry.closing !== undefined) return;
    try { entry.closing = entry.connection.close(); }
    catch { entry.closing = Promise.reject(new Error("connection-cleanup-failed")); }
    const observer = entry.closing;
    void observer.then(() => { attachments.delete(key); }, () => {
      entry.failed = true;
      if (entry.closing === observer) delete entry.closing;
    });
  };
  const receive = async (text: string): Promise<void> => {
    if (stopped) return;
    if (new TextEncoder().encode(text).byteLength > 2098176) throw new Error("bad-connection-message");
    let value: unknown;
    try { value = JSON.parse(text); } catch { throw new Error("bad-connection-message"); }
    if (!Value.Check(incoming, value)) throw new Error("bad-connection-message");
    const key = value.connection;
    const entry = attachments.get(key);
    if (value.kind === "disconnect") { if (entry !== undefined) retire(key, entry); return; }
    if (value.kind === "message") {
      if (entry?.active !== true) throw new Error("connection-unavailable");
      if (entry.connection !== undefined) entry.connection.receive(value.text);
      else {
        const bytes = new TextEncoder().encode(value.text).byteLength;
        if (entry.pending.length >= 100 || entry.bytes + bytes > 1048576) { retire(key, entry); throw new Error("connection-limited"); }
        entry.bytes += bytes; entry.pending.push(value.text);
      }
      return;
    }
    if (key <= last) throw new Error("connection-unavailable");
    if (attachments.size >= 32) throw new Error("connection-limited");
    last = key;
    const opening: Attachment = { active: true, pending: [], bytes: 0 };
    attachments.set(key, opening);
    const assets = options.assets;
    let display: ConnectionDisplayPolicy | undefined = options.display;
    if (assets !== undefined) {
      let custody: Pick<AssetDelivery, "acquire" | "onRetired">;
      try { custody = assets.forAttachment(key); }
      catch (error) { attachments.delete(key); throw error; }
      display = { ...options.display, assets: {
        acquire: (bytes, maxFrame) => custody.acquire(bytes, maxFrame),
        onRetired: listener => custody.onRetired(listener),
        sendFrame: async (text: string): Promise<void> => {
          if (stopped || !opening.active) throw new Error("connection-unavailable");
          try { await assets.write({ kind: "message", connection: key, text }); }
          catch (error) { retire(key, opening); throw error; }
          if (stopped || !opening.active) throw new Error("connection-unavailable");
        },
      } };
    }
    void options.area.connect(by, message => {
      if (!stopped && opening.active) options.send({ kind: "message", connection: key, text: message });
    }, display).then(connection => {
      opening.connection = connection;
      if (stopped || !opening.active) { retire(key, opening); return; }
      options.send({ kind: "connected", connection: key });
      if (notes !== undefined) options.send({ kind: "message", connection: key, text: notes });
      for (const text of opening.pending) { if (opening.active && !stopped) connection.receive(text); }
      opening.pending = []; opening.bytes = 0;
    }).catch(() => {
      if (opening.connection !== undefined) retire(key, opening);
      else attachments.delete(key);
      if (!stopped && opening.active) options.send({ kind: "closed", connection: key });
    });
  };
  return {
    receive,
    publish: (value: PageData, person?: string): void => {
      if (stopped || (person !== undefined && (by.kind !== "person" || by.id !== person))) return;
      let text = JSON.stringify({ kind: "application", value });
      if (new TextEncoder().encode(text).byteLength > 1048576) {
        if (value.kind !== "notes") return;
        text = JSON.stringify({ kind: "application", value: { kind: "notes-limited" } });
      }
      if (value.kind === "notes" || value.kind === "notes-limited") notes = text;
      for (const [connection, entry] of attachments) if (entry.active && entry.connection !== undefined) options.send({ kind: "message", connection, text });
    },
    close: (): Promise<CleanupReport> => {
      stopped = true;
      for (const [key, entry] of attachments) retire(key, entry);
      const debts = [...attachments].map(([connection, entry]) => ({ kind: "connection-cleanup", connection,
        phase: entry.failed ? "failed" : entry.connection === undefined ? "opening" : "closing" }));
      return Promise.resolve({ complete: debts.length === 0, settled: debts.length === 0, debts });
    },
  };
}
