import type { Transport } from "@extension-foundation/host/client";

export interface I8bBrowserLimits {
  readonly maxFrameBytes: number;
  readonly maxQueuedMessages: number;
  /** Maximum UTF-16 byte allowance for the pre-open queue. */
  readonly maxQueuedBytes: number;
  /** Maximum browser WebSocket buffered payload bytes. */
  readonly maxBufferedBytes: number;
}

/** The page can reach only its own fixture server; its actor comes from the cookie. */
export function i8bBrowserTransport(limits: I8bBrowserLimits): Transport {
  if (![limits.maxFrameBytes, limits.maxQueuedMessages, limits.maxQueuedBytes, limits.maxBufferedBytes]
    .every(value => Number.isSafeInteger(value) && value > 0)) throw new Error("i8b-test-limits-invalid");
  const socketUrl = new URL("/socket", location.href);
  if (socketUrl.origin !== location.origin || (socketUrl.protocol !== "http:" && socketUrl.protocol !== "https:")) {
    throw new Error("i8b-test-origin-invalid");
  }
  socketUrl.protocol = socketUrl.protocol === "https:" ? "wss:" : "ws:";
  return { open: on => {
    const socket = new WebSocket(socketUrl.href);
    const queue: string[] = [];
    let queuedBytes = 0;
    let active = true;
    const stop = (notify: boolean): void => {
      if (!active) return;
      active = false; queue.length = 0; queuedBytes = 0;
      if (socket.readyState < WebSocket.CLOSING) socket.close();
      if (notify) on.closed();
    };
    const write = (text: string, bytes: number): void => {
      if (socket.readyState !== WebSocket.OPEN || bytes > limits.maxBufferedBytes - socket.bufferedAmount) {
        throw new Error("i8b-test-output-unavailable");
      }
      socket.send(text);
    };
    socket.addEventListener("open", () => {
      if (!active) return;
      try {
        for (const text of queue) write(text, new TextEncoder().encode(text).byteLength);
        queue.length = 0; queuedBytes = 0;
      } catch { stop(true); }
    });
    socket.addEventListener("message", event => {
      if (!active) return;
      if (typeof event.data !== "string" || event.data.length > limits.maxFrameBytes) { stop(true); return; }
      if (new TextEncoder().encode(event.data).byteLength > limits.maxFrameBytes) { stop(true); return; }
      try { on.message(event.data); } catch { stop(true); }
    });
    socket.addEventListener("close", () => { stop(true); });
    socket.addEventListener("error", () => { stop(true); });
    return {
      send: text => {
        if (!active || text.length > limits.maxFrameBytes) throw new Error("i8b-test-output-unavailable");
        const bytes = new TextEncoder().encode(text).byteLength;
        if (bytes > limits.maxFrameBytes) throw new Error("i8b-test-output-unavailable");
        if (socket.readyState === WebSocket.OPEN) { write(text, bytes); return; }
        const held = text.length * 2;
        if (socket.readyState !== WebSocket.CONNECTING || queue.length >= limits.maxQueuedMessages
          || held > limits.maxQueuedBytes - queuedBytes) throw new Error("i8b-test-output-unavailable");
        queuedBytes += held; queue.push(text);
      },
      close: () => { stop(false); },
    };
  } };
}
