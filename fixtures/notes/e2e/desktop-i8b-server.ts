import { createHash, randomBytes } from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:http";
import type { IncomingMessage } from "node:http";
import { WebSocket, WebSocketServer } from "ws";
import type { Area, AssetDelivery, Connection, ConnectionDisplayPolicy, Subject } from "@extension-foundation/host";

const cookieName = "i8b_test";
const page = '<!doctype html><meta charset="utf-8"><title>Notes TEST</title><main id="root"></main><script type="module" src="/fixture.js"></script>';

type Custody = Pick<AssetDelivery, "acquire" | "onRetired">;
export interface I8bLimits {
  readonly maxConnections: number;
  readonly maxIncomingBytes: number;
  readonly maxQueuedMessages: number;
  readonly maxQueuedBytes: number;
  readonly maxOutgoingBytes: number;
  readonly maxScriptBytes: number;
}
export interface I8bTransportInput {
  /** Already acquired actual Notes area; this adapter never opens another Host or database. */
  readonly area: Pick<Area, "connect">;
  /** Test-owned accounts; the peer never supplies a Subject. */
  readonly actors: readonly Subject[];
  /** Exact application-owned bootstrap bundle, never a plugin's file or a request path. */
  readonly script: Uint8Array;
  readonly scriptSha256: string;
  readonly limits: I8bLimits;
  readonly display?: Omit<ConnectionDisplayPolicy, "assets">;
  /** The caller owns real PluginFiles.read, reservations and any proven retirement signal.
   * Socket closure is not passed as proof of transport or browser realm retirement. */
  readonly assets: (subject: Subject) => Custody;
}
interface Session { readonly socket: WebSocket; readonly done: Promise<void> }

const validLimits = (limits: I8bLimits): boolean => [limits.maxConnections, limits.maxIncomingBytes, limits.maxQueuedMessages,
  limits.maxQueuedBytes, limits.maxOutgoingBytes, limits.maxScriptBytes].every(value => Number.isSafeInteger(value) && value > 0);

/** Disposable same-origin TEST route for an already-owned Notes Host. */
export async function openI8bTransport(input: I8bTransportInput) {
  if (!validLimits(input.limits) || input.actors.length === 0) throw new Error("i8b-test-input-invalid");
  if (input.script.byteLength > input.limits.maxScriptBytes || !/^[0-9a-f]{64}$/u.test(input.scriptSha256)) throw new Error("i8b-test-script-invalid");
  const script = Buffer.from(input.script);
  if (createHash("sha256").update(script).digest("hex") !== input.scriptSha256) throw new Error("i8b-test-script-invalid");
  const sessions = input.actors.map(subject => ({ subject: Object.freeze({ ...subject }), value: randomBytes(32).toString("hex") }));
  const credentials = new Map(sessions.map(session => [session.value, session.subject]));
  if (credentials.size !== sessions.length) throw new Error("i8b-test-session-collision");
  const authenticate = (request: IncomingMessage): Subject | undefined => {
    const entries = (request.headers.cookie ?? "").split(";").map(part => {
      const at = part.indexOf("=");
      return { name: (at < 0 ? part : part.slice(0, at)).trim(), value: at < 0 ? undefined : part.slice(at + 1).trim() };
    }).filter(part => part.name === cookieName);
    if (entries.length !== 1) return undefined;
    const token = entries[0]?.value;
    return token === undefined || !/^[0-9a-f]{64}$/u.test(token) ? undefined : credentials.get(token);
  };
  let origin = "";
  let closing = false;
  let connections = 0;
  const clients = new Set<Session>();
  const failures: unknown[] = [];
  const server = createServer((request, response) => {
    const host = origin === "" ? "" : new URL(origin).host;
    if (closing || request.headers.host !== host || authenticate(request) === undefined || request.method !== "GET") {
      response.writeHead(403, { "cache-control": "no-store" }); response.end(); return;
    }
    if (request.url === "/") {
      response.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store",
        "referrer-policy": "no-referrer", "x-content-type-options": "nosniff",
        "content-security-policy": `default-src 'none'; script-src 'self' blob:; style-src 'self' 'unsafe-inline'; connect-src 'self' ws://${host}; img-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'` });
      response.end(page); return;
    }
    if (request.url === "/fixture.js") {
      response.writeHead(200, { "content-type": "text/javascript; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff" });
      response.end(script); return;
    }
    response.writeHead(404, { "cache-control": "no-store" }); response.end();
  });
  server.maxConnections = input.limits.maxConnections;
  server.on("error", error => { failures.push(error); });
  const webSockets = new WebSocketServer({ noServer: true, maxPayload: input.limits.maxIncomingBytes, perMessageDeflate: false });
  webSockets.on("error", error => { failures.push(error); });

  const attach = (socket: WebSocket, subject: Subject): void => {
    let alive = true;
    socket.on("error", () => { socket.terminate(); });
    let connection: Connection | undefined;
    let queuedBytes = 0;
    let outgoingBytes = 0;
    const queued: string[] = [];
    const writes = new Set<Promise<void>>();
    const sendFrame = (text: string): Promise<void> => {
      const bytes = Buffer.byteLength(text, "utf8");
      if (!alive || socket.readyState !== WebSocket.OPEN || bytes > input.limits.maxOutgoingBytes - outgoingBytes) {
        return Promise.reject(new Error("i8b-test-output-unavailable"));
      }
      outgoingBytes += bytes;
      let finish: (error?: Error | null) => void = () => {};
      let finished = false;
      const settled = new Promise<void>((resolve, reject) => {
        finish = error => {
          if (finished) return;
          finished = true; outgoingBytes -= bytes;
          if (error == null) resolve(); else reject(error);
        };
      });
      writes.add(settled);
      void settled.then(() => { writes.delete(settled); }, () => { writes.delete(settled); });
      try { socket.send(text, finish); } catch (error) { finish(error instanceof Error ? error : new Error("i8b-test-write-failed")); }
      return settled;
    };
    const send = (text: string): void => { void sendFrame(text).catch(() => { socket.terminate(); }); };
    const custody = input.assets(subject);
    // Only the caller's separately owned onRetired may report retirement.
    const assets: AssetDelivery = { acquire: (bytes, maxFrame) => custody.acquire(bytes, maxFrame),
      onRetired: listener => custody.onRetired(listener), sendFrame };
    const opened = Promise.resolve().then(() => {
      connections += 1;
      return input.area.connect(subject, send, { ...input.display, assets });
    });
    void opened.then(value => {
      connection = value;
      if (!alive) return;
      for (const text of queued) value.receive(text);
      queued.length = 0; queuedBytes = 0;
    }).catch(() => { socket.terminate(); });
    socket.on("message", (data, binary) => {
      if (!alive || binary || !Buffer.isBuffer(data)) { socket.terminate(); return; }
      if (connection !== undefined) { try { connection.receive(data.toString("utf8")); } catch { socket.terminate(); } return; }
      if (queued.length >= input.limits.maxQueuedMessages || data.length > input.limits.maxQueuedBytes - queuedBytes) { socket.terminate(); return; }
      queuedBytes += data.length; queued.push(data.toString("utf8"));
    });
    const closed = new Promise<void>(resolve => { socket.once("close", () => { resolve(); }); });
    const done = closed.then(async () => {
      alive = false; queued.length = 0; queuedBytes = 0;
      const results = await Promise.allSettled([opened.then(value => value.close()), ...writes]);
      const rejected = results.filter(result => result.status === "rejected");
      if (rejected.length > 0) throw new Error("i8b-test-connection-cleanup-failed");
    });
    const session: Session = { socket, done };
    clients.add(session);
    void done.then(() => { clients.delete(session); }, error => { clients.delete(session); failures.push(error); });
  };
  server.on("upgrade", (request, socket, head) => {
    socket.on("error", () => { socket.destroy(); });
    const subject = authenticate(request);
    const host = origin === "" ? "" : new URL(origin).host;
    if (closing || request.url !== "/socket" || request.headers.host !== host || request.headers.origin !== origin
      || subject === undefined || clients.size >= input.limits.maxConnections) { socket.destroy(); return; }
    try { webSockets.handleUpgrade(request, socket, head, connection => {
      try { attach(connection, subject); } catch { connection.terminate(); }
    }); } catch { socket.destroy(); }
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (typeof address !== "object" || address === null) throw new Error("i8b-test-listen-failed");
  origin = `http://127.0.0.1:${address.port}`;
  let stopped: Promise<void> | undefined;
  return { origin, cookieName, sessions, connections: () => connections, close: (): Promise<void> => {
    stopped ??= (async () => {
      closing = true;
      const active = [...clients];
      for (const session of active) session.socket.terminate();
      const serverClosed = new Promise<void>((resolve, reject) => server.close(error => { if (error === undefined) resolve(); else reject(error); }));
      const socketServerClosed = new Promise<void>((resolve, reject) => webSockets.close(error => { if (error === undefined) resolve(); else reject(error); }));
      const results = await Promise.allSettled([serverClosed, socketServerClosed, ...active.map(session => session.done)]);
      if (failures.length > 0 || results.some(result => result.status === "rejected")) throw new Error("i8b-test-cleanup-failed");
    })();
    return stopped;
  } };
}
