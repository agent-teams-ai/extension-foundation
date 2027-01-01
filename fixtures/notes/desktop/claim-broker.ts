import { randomUUID } from "node:crypto";
import { createClaimFrameReceiver, type ClientDigest } from "@extension-foundation/host/client";

/** TEST capacity must account separately for parser, Response and page/realm copies. */
export interface ClaimLimits {
  readonly maxTransfers: number;
  readonly budgetBytes: number;
  readonly chargeBytes: number;
  readonly parserBytes: number;
}
interface Source { readonly reference: string }
export class ClaimError extends Error {
  readonly code: "limited" | "unavailable" | "denied";
  readonly retry: "never" | "later" | "after-grant";
  constructor(code: "limited" | "unavailable" | "denied", retry: "never" | "later" | "after-grant") {
    super("notes-claim-refused");
    this.code = code; this.retry = retry;
  }
}
interface Ticket {
  readonly connection: number; readonly request: number; readonly path: string;
  readonly resolveUrl: (url: string) => void; readonly rejectUrl: (error: Error) => void;
  claim?: string; closed: boolean; consuming: boolean; retained: boolean;
  charge: number; parser: number;
  receiver?: ReturnType<typeof createClaimFrameReceiver>;
  resolveResponse?: (response: Response) => void; rejectResponse?: (error: Error) => void;
}
const unavailable = (): ClaimError => new ClaimError("unavailable", "never");
const limited = (): ClaimError => new ClaimError("limited", "later");
const object = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const refusal = (value: Record<string, unknown>): ClaimError => {
  if (value.code === "limited" && value.retry === "later") return limited();
  if (value.code === "unavailable" && (value.retry === "never" || value.retry === "later")) return new ClaimError("unavailable", value.retry);
  if (value.code === "denied" && (value.retry === "never" || value.retry === "after-grant")) return new ClaimError("denied", value.retry);
  return unavailable();
};

/** One application owner. No renderer can mint a Host claim or select another attachment. */
export function createClaimBroker(limits: ClaimLimits, send: (value: object) => boolean, crypto: ClientDigest) {
  for (const value of [limits.maxTransfers, limits.budgetBytes, limits.chargeBytes, limits.parserBytes]) {
    if (!Number.isSafeInteger(value) || value <= 0) throw new RangeError("notes-claim-budget-required");
  }
  if (limits.parserBytes >= limits.chargeBytes) throw new RangeError("notes-claim-budget-required");
  const responseBytes = limits.chargeBytes - limits.parserBytes;
  const tickets = new Set<Ticket>();
  const sequences = new Map<number, number>();
  let held = 0;
  let admitting = true;
  let drainFlight: Promise<void> | undefined;
  let notifyDrain: (() => void) | undefined;
  const pending = (): number => [...tickets].filter(ticket => !ticket.retained).length;
  const settled = (): void => { if (pending() === 0) notifyDrain?.(); };
  const release = (ticket: Ticket): void => {
    if (ticket.retained || !tickets.delete(ticket)) return;
    held -= ticket.charge;
    ticket.charge = 0; ticket.parser = 0;
    void ticket.receiver?.close();
    settled();
  };
  const stop = (ticket: Ticket, error: ClaimError = unavailable()): void => {
    if (ticket.closed) return;
    ticket.closed = true;
    ticket.rejectUrl(error); ticket.rejectResponse?.(error);
    if (ticket.claim !== undefined) {
      send({ kind: "claim-stop", connection: ticket.connection, claim: ticket.claim });
    }
    // An unused claim waits for child revocation acknowledgement; dispatched work waits for its terminal.
  };
  const open = (connection: number, from: Source, view: number) => {
    if (!admitting) throw unavailable();
    if (tickets.size >= limits.maxTransfers) throw limited();
    const request = (sequences.get(connection) ?? 0) + 1;
    if (!Number.isSafeInteger(request)) throw unavailable();
    sequences.set(connection, request);
    let resolveUrl: (url: string) => void = () => {};
    let rejectUrl: (error: Error) => void = () => {};
    const url = new Promise<string>((resolve, reject) => { resolveUrl = resolve; rejectUrl = reject; });
    const ticket: Ticket = { connection, request, path: `notes://app/modules/${randomUUID()}.js`, resolveUrl, rejectUrl,
      closed: false, consuming: false, retained: false, charge: 0, parser: 0 };
    tickets.add(ticket);
    if (!send({ kind: "claim-issue", connection, request, from, view, part: "web" })) {
      ticket.closed = true; rejectUrl(unavailable()); release(ticket);
    }
    return { url, close: () => { stop(ticket); } };
  };
  const read = (connection: number, url: string): Promise<Response> | undefined => {
    const ticket = [...tickets].find(item => item.connection === connection && item.path === url);
    if (ticket === undefined || ticket.closed || ticket.consuming || ticket.claim === undefined || ticket.receiver === undefined) return undefined;
    ticket.consuming = true;
    const response = new Promise<Response>((resolve, reject) => { ticket.resolveResponse = resolve; ticket.rejectResponse = reject; });
    if (!send({ kind: "claim-consume", connection, claim: ticket.claim })) {
      stop(ticket); // No retirement is inferred for an uncertain transport failure.
    }
    return response;
  };
  const message = (value: unknown): boolean => {
    if (!object(value) || typeof value.kind !== "string" || typeof value.connection !== "number" || !Number.isSafeInteger(value.connection)) return false;
    if (value.kind === "claim-issued" || value.kind === "claim-refused") {
      if (typeof value.request !== "number" || !Number.isSafeInteger(value.request)) return true;
      const ticket = [...tickets].find(item => item.connection === value.connection && item.request === value.request);
      if (ticket === undefined) return true;
      if (ticket.claim !== undefined) return true;
      if (value.kind === "claim-refused") { ticket.rejectUrl(refusal(value)); release(ticket); return true; }
      if (typeof value.claim !== "string" || value.claim.length === 0 || value.claim.length > 200) { stop(ticket); return true; }
      ticket.claim = value.claim;
      if (ticket.closed) send({ kind: "claim-stop", connection: ticket.connection, claim: ticket.claim });
      else {
        if (typeof value.size !== "number" || typeof value.fileDigest !== "string") { stop(ticket); return true; }
        let receiver: ReturnType<typeof createClaimFrameReceiver>;
        try { receiver = createClaimFrameReceiver({ parserBytes: limits.parserBytes, crypto, expected: { size: value.size, fileDigest: value.fileDigest } }); }
        catch { stop(ticket); return true; }
        const charge = responseBytes + receiver.reservationBytes;
        if (!Number.isSafeInteger(charge) || charge > limits.budgetBytes - held) {
          void receiver.close(); stop(ticket, limited()); return true;
        }
        ticket.receiver = receiver; ticket.parser = receiver.reservationBytes; ticket.charge = charge; held += charge;
        ticket.resolveUrl(ticket.path);
      }
      return true;
    }
    if (value.kind === "claim-stopped") {
      if (typeof value.claim !== "string") return true;
      const ticket = [...tickets].find(item => item.connection === value.connection && item.claim === value.claim);
      if (ticket !== undefined && ticket.closed && !ticket.consuming) release(ticket);
      return true;
    }
    if (value.kind !== "claim-frame" && value.kind !== "claim-failed") return false;
    if (typeof value.claim !== "string") return true;
    const ticket = [...tickets].find(item => item.connection === value.connection && item.claim === value.claim && item.consuming);
    if (ticket === undefined || ticket.receiver === undefined) return true;
    if (value.kind === "claim-failed") {
      ticket.rejectResponse?.(refusal(value));
      void ticket.receiver.close().then(() => { release(ticket); }, () => {});
      return true;
    }
    if (typeof value.text !== "string" || value.text.length > 1_048_576) { stop(ticket); return true; }
    let kind: unknown;
    try { const decoded: unknown = JSON.parse(value.text); kind = object(decoded) ? decoded.kind : undefined; }
    catch { stop(ticket); return true; }
    if (kind === "asset-complete") {
      try {
        const bytes = ticket.receiver.complete(value.text);
        if (ticket.closed) { release(ticket); return true; }
        // Response and Chromium can retain copies; retain this charge as explicit debt.
        const response = new Response(Uint8Array.from(bytes).buffer, { headers: { "content-type": "text/javascript; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff" } });
        held -= ticket.parser; ticket.charge -= ticket.parser; ticket.parser = 0;
        ticket.retained = true; ticket.resolveResponse?.(response); settled();
      } catch { stop(ticket); }
      return true;
    }
    void ticket.receiver.frame(value.text).then(({ offset }) => {
      if (!send({ kind: "claim-ack", connection: ticket.connection, claim: ticket.claim, offset })) stop(ticket);
    }, () => { stop(ticket); });
    return true;
  };
  const disconnect = (connection: number): void => {
    sequences.delete(connection);
    for (const ticket of tickets) if (ticket.connection === connection) stop(ticket);
  };
  const drain = (): Promise<void> => {
    admitting = false;
    for (const ticket of tickets) if (!ticket.retained) stop(ticket);
    if (pending() === 0) return Promise.resolve();
    drainFlight ??= new Promise<void>(resolve => { notifyDrain = resolve; });
    return drainFlight;
  };
  const resume = (): void => {
    if (pending() !== 0) throw new Error("notes-claim-cleanup-pending");
    drainFlight = undefined; notifyDrain = undefined; admitting = true;
  };
  return { open, read, message, disconnect, drain, resume, pending,
    usage: () => ({ held, retained: [...tickets].filter(ticket => ticket.retained).length }) };
}
