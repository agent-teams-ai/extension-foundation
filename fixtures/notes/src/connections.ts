import type { Area, AssetDelivery, CleanupReport, Connection, ConnectionDisplayPolicy, Subject } from "@extension-foundation/host";
import { HostError } from "@extension-foundation/host";
import { Type } from "typebox";
import { Value } from "typebox/value";
import type { PageData } from "./page-data.ts";

const id = Type.Integer({ minimum: 1, maximum: Number.MAX_SAFE_INTEGER });
const closed = { additionalProperties: false };
const claimRefusal = (error: unknown): { readonly code: "limited" | "unavailable" | "denied"; readonly retry: "later" | "never" | "after-grant" } | undefined => {
  if (!(error instanceof HostError)) return undefined;
  if (error.code === "limited" && error.retry === "later") return { code: "limited", retry: "later" };
  if (error.code === "unavailable" && (error.retry === "never" || error.retry === "later")) {
    return { code: "unavailable", retry: error.retry };
  }
  if (error.code === "denied" && (error.retry === "never" || error.retry === "after-grant")) {
    return { code: "denied", retry: error.retry };
  }
  return undefined;
};
const incoming = Type.Union([
  Type.Object({ kind: Type.Literal("connect"), connection: id, project: Type.Optional(Type.Union([Type.Literal("P7"), Type.Literal("P8")])) }, closed),
  Type.Object({ kind: Type.Literal("message"), connection: id, text: Type.String() }, closed),
  Type.Object({ kind: Type.Literal("disconnect"), connection: id }, closed),
  Type.Object({ kind: Type.Literal("claim-issue"), connection: id, request: id,
    from: Type.Object({ reference: Type.String({ minLength: 1, maxLength: 200 }) }, closed),
    view: Type.Integer({ minimum: 0, maximum: Number.MAX_SAFE_INTEGER }), part: Type.Literal("web") }, closed),
  Type.Object({ kind: Type.Literal("claim-consume"), connection: id, claim: Type.String({ minLength: 1, maxLength: 200 }) }, closed),
  Type.Object({ kind: Type.Literal("claim-ack"), connection: id, claim: Type.String({ minLength: 1, maxLength: 200 }),
    offset: Type.Integer({ minimum: 0, maximum: Number.MAX_SAFE_INTEGER }) }, closed),
  Type.Object({ kind: Type.Literal("claim-stop"), connection: id, claim: Type.String({ minLength: 1, maxLength: 200 }) }, closed),
]);
type ClaimFacet = Parameters<NonNullable<ConnectionDisplayPolicy["claims"]>>[0];
interface Attachment {
  active: boolean; connection?: Connection; closing?: Promise<void>; pending: string[]; bytes: number; failed?: true;
  claims?: ClaimFacet; mainCustody?: Pick<AssetDelivery, "onRetired">; issues: Set<number>; flights: Set<string>;
  operations: Set<Promise<void>>; lastClaimRequest: number; closed?: true;
}

/** Reserve each ID before opening. Disconnect/EOF revoke it without awaiting authentication. */
export function connectionLines(options: {
  readonly area: Pick<Area, "connect">;
  readonly by: Subject;
  readonly display?: Omit<ConnectionDisplayPolicy, "assets" | "claims" | "claimScope">;
  /** TEST application owner admits the candidate; the native sender grants nothing. */
  readonly projectOpening?: (project: "P7" | "P8", by: Subject) => NonNullable<ConnectionDisplayPolicy["openInstance"]> | undefined;
  readonly send: (message: object) => void;
  /** A qualified caller owns admission; Notes owns only the attachment's settled output. */
  readonly assets?: {
    readonly forAttachment: (connection: number) => Pick<AssetDelivery, "acquire" | "onRetired">;
    readonly write: (message: object) => Promise<void>;
  };
  /** Trusted main-process substream; retirement must concern this writer's own custody. */
  readonly claims?: { readonly scope: NonNullable<ConnectionDisplayPolicy["claimScope"]>;
    readonly forAttachment: (connection: number) => Pick<AssetDelivery, "onRetired"> };
}) {
  if (options.display !== undefined && ("assets" in options.display || "claims" in options.display || "claimScope" in options.display)) throw new Error("invalid-connection-display");
  if (options.claims !== undefined && options.assets === undefined) throw new Error("claim-owner-required");
  const attachments = new Map<number, Attachment>();
  const by = Object.freeze({ ...options.by });
  let last = 0;
  let stopped = false;
  let notes: string | undefined;
  const release = (key: number, entry: Attachment): void => {
    if (entry.closed === true && entry.operations.size === 0 && entry.failed !== true) attachments.delete(key);
  };
  const track = (key: number, entry: Attachment, work: Promise<void>): void => {
    entry.operations.add(work);
    void work.then(() => { entry.operations.delete(work); release(key, entry); }, () => {
      entry.operations.delete(work); entry.failed = true;
      const notify = entry.active; retire(key, entry);
      if (notify) { try { options.send({ kind: "closed", connection: key }); } catch { /* failed debt remains */ } }
      release(key, entry);
    });
  };
  const retire = (key: number, entry: Attachment): void => {
    entry.active = false; entry.pending = []; entry.bytes = 0;
    if (entry.connection === undefined || entry.closing !== undefined) return;
    try { entry.closing = entry.connection.close(); }
    catch { entry.closing = Promise.reject(new Error("connection-cleanup-failed")); }
    const observer = entry.closing;
    void observer.then(() => { entry.closed = true; release(key, entry); }, error => {
      // A bounded observer may be retried against the same owner after real work settles.
      if (!(error instanceof HostError && error.code === "connection-cleanup-pending")) entry.failed = true;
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
    if (value.kind === "claim-issue" || value.kind === "claim-consume" || value.kind === "claim-ack" || value.kind === "claim-stop") {
      const assets = options.assets;
      if (entry === undefined || entry.claims === undefined || entry.mainCustody === undefined || assets === undefined) return;
      const facet = entry.claims;
      const write = (message: object): Promise<void> => Promise.resolve().then(() => assets.write(message))
        .catch(() => { throw new Error("claim-writer-failed"); });
      if (value.kind === "claim-ack" || value.kind === "claim-stop") {
        if (value.kind === "claim-stop" && entry.operations.size >= 32) {
          const notify = entry.active; retire(key, entry);
          if (notify) { try { options.send({ kind: "closed", connection: key }); } catch { entry.failed = true; } }
          return;
        }
        try {
          if (value.kind === "claim-ack") facet.ack(value.claim, value.offset);
          else {
            facet.stop(value.claim);
            track(key, entry, write({ kind: "claim-stopped", connection: key, claim: value.claim }));
          }
        }
        catch { entry.failed = true; retire(key, entry); }
        return;
      }
      if (!entry.active || entry.connection === undefined) return;
      // Refusal writes are work too. A stalled writer must not create an unbounded queue.
      if (entry.operations.size >= 32) {
        retire(key, entry);
        try { options.send({ kind: "closed", connection: key }); } catch { entry.failed = true; }
        return;
      }
      if (value.kind === "claim-issue") {
        if (value.request <= entry.lastClaimRequest) {
          track(key, entry, write({ kind: "claim-refused", connection: key, request: value.request, code: "unavailable", retry: "never" }));
          return;
        }
        entry.lastClaimRequest = value.request;
        if (entry.issues.size >= 32) {
          track(key, entry, write({ kind: "claim-refused", connection: key, request: value.request, code: "limited", retry: "later" }));
          return;
        }
        entry.issues.add(value.request);
        const work = Promise.resolve().then(() => facet.issue({ from: value.from, view: value.view, part: value.part })).then(async receipt => {
          const { claim, size, fileDigest } = receipt;
          if (!entry.active || stopped) {
            facet.stop(claim);
            if (!stopped) await write({ kind: "claim-refused", connection: key, request: value.request, code: "unavailable", retry: "never" });
            return;
          }
          try { await write({ kind: "claim-issued", connection: key, request: value.request, claim, size, fileDigest }); }
          catch (error) { facet.stop(claim); throw error; }
          if (!entry.active || stopped) facet.stop(claim);
        }, async error => {
          const refusal = claimRefusal(error);
          if (refusal === undefined) throw error;
          if (!stopped) await write({ kind: "claim-refused", connection: key, request: value.request, ...refusal });
        })
          .finally(() => { entry.issues.delete(value.request); });
        track(key, entry, work);
        return;
      }
      const claim = value.claim;
      if (entry.flights.has(claim)) {
        track(key, entry, write({ kind: "claim-failed", connection: key, claim, code: "unavailable", retry: "never" }));
        return;
      }
      if (entry.flights.size >= 32) {
        track(key, entry, write({ kind: "claim-failed", connection: key, claim, code: "limited", retry: "later" }));
        return;
      }
      entry.flights.add(claim);
      const custody = entry.mainCustody;
      const work = Promise.resolve().then(() => facet.consume(claim, {
        onRetired: listener => {
          let unsubscribe: () => void;
          try { unsubscribe = custody.onRetired(listener); }
          catch { throw new Error("claim-retirement-observer-failed"); }
          return () => {
            try { unsubscribe(); } catch { throw new Error("claim-retirement-observer-failed"); }
          };
        },
        sendFrame: async text => {
          if (stopped || !entry.active) throw new Error("claim-unavailable");
          const message = { kind: "claim-frame", connection: key, claim, text };
          if (new TextEncoder().encode(JSON.stringify(message)).byteLength > 2098176) throw new Error("claim-frame-too-large");
          await write(message);
          if (stopped || !entry.active) throw new Error("claim-unavailable");
        },
      })).catch(async error => {
        const refusal = claimRefusal(error);
        if (refusal === undefined) throw error;
        // A terminal cleanup result is still needed after per-window disconnect.
        if (!stopped) await write({ kind: "claim-failed", connection: key, claim, ...refusal });
      })
        .finally(() => { entry.flights.delete(claim); });
      track(key, entry, work);
      return;
    }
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
    const opening: Attachment = { active: true, pending: [], bytes: 0, issues: new Set(), flights: new Set(),
      operations: new Set(), lastClaimRequest: 0 };
    attachments.set(key, opening);
    let instance: NonNullable<ConnectionDisplayPolicy["openInstance"]> | undefined;
    if (value.project === undefined && options.projectOpening !== undefined) {
      attachments.delete(key);
      options.send({ kind: "closed", connection: key });
      return;
    }
    if (value.project !== undefined) {
      try { instance = options.projectOpening?.(value.project, by); } catch { instance = undefined; }
      if (instance === undefined) {
        attachments.delete(key);
        options.send({ kind: "closed", connection: key });
        return;
      }
    }
    const assets = options.assets;
    let display: ConnectionDisplayPolicy | undefined = instance === undefined ? options.display : { ...options.display, openInstance: instance };
    if (assets !== undefined) {
      let custody: Pick<AssetDelivery, "acquire" | "onRetired">;
      try { custody = assets.forAttachment(key); }
      catch (error) { attachments.delete(key); throw error; }
      display = { ...display, assets: {
        acquire: (bytes, maxFrame) => custody.acquire(bytes, maxFrame),
        onRetired: listener => custody.onRetired(listener),
        sendFrame: async (text: string): Promise<void> => {
          if (stopped || !opening.active) throw new Error("connection-unavailable");
          try { await assets.write({ kind: "message", connection: key, text }); }
          catch (error) { retire(key, opening); throw error; }
          if (stopped || !opening.active) throw new Error("connection-unavailable");
        },
      } };
      if (options.claims !== undefined) {
        try { opening.mainCustody = options.claims.forAttachment(key); }
        catch (error) { attachments.delete(key); throw error; }
        display = { ...display, claimScope: options.claims.scope, claims: facet => { opening.claims = facet; } };
      }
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
    close: (): Promise<CleanupReport & { readonly debts: readonly { readonly kind: string; readonly connection: number; readonly phase: string }[] }> => {
      stopped = true;
      for (const [key, entry] of attachments) retire(key, entry);
      const debts = [...attachments].map(([connection, entry]) => ({ kind: "connection-cleanup", connection,
        phase: entry.failed ? "failed" : entry.connection === undefined ? "opening" : "closing" }));
      return Promise.resolve({ complete: debts.length === 0, settled: debts.length === 0, debts });
    },
  };
}
