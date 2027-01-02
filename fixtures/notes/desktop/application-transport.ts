import type { Transport } from "@extension-foundation/host/client";
import type { Json } from "@extension-foundation/core";
import type { PageData } from "../src/page-data.ts";

const json = (value: unknown): value is Json => value === null || typeof value === "string" || typeof value === "boolean"
  || (typeof value === "number" && Number.isFinite(value))
  || (Array.isArray(value) ? value.every(json) : typeof value === "object" && value !== null && Object.values(value).every(json));

/** The application's two explicit snapshots share framing, not the plugin command namespace. */
export function applicationTransport(transport: Transport, onValue: (value: PageData | undefined) => void): Transport {
  return { open: on => {
    let active = true;
    const clear = (): void => { if (active) { active = false; onValue(undefined); } };
    const connection = transport.open({
    message: text => {
      if (!active) return;
      let data: unknown;
      try { data = JSON.parse(text); } catch { on.message(text); return; }
      if (data !== null && typeof data === "object" && "kind" in data && data.kind === "application") {
        if (!("value" in data) || data.value === null || typeof data.value !== "object" || !("kind" in data.value)) return;
        const value = data.value;
        if (value.kind === "unavailable" && "code" in value && value.code === "cleanup-not-settled") onValue({ kind: "unavailable", code: value.code });
        else if (value.kind === "notes-limited") onValue({ kind: "notes-limited" });
        else if (value.kind === "notes" && "items" in value && Array.isArray(value.items) && value.items.every((item: unknown) =>
          item !== null && typeof item === "object" && "id" in item && typeof item.id === "string" && "project" in item && typeof item.project === "string" && "title" in item && typeof item.title === "string" && "text" in item && typeof item.text === "string")) {
          onValue({ kind: "notes", items: value.items.map(item => ({ id: item.id, project: item.project, title: item.title, text: item.text })) });
        } else if (value.kind === "notification" && "title" in value && typeof value.title === "string") {
          // Links remain plain validated Host data and confer no command permission.
          const open = "open" in value ? value.open : undefined;
          if (open === undefined) { onValue({ kind: "notification", title: value.title }); return; }
          if (open === null || typeof open !== "object" || !("target" in open) || typeof open.target !== "string" || !("input" in open) || !json(open.input)) return;
          onValue({ kind: "notification", title: value.title, open: { target: open.target, input: open.input } });
        }
        return;
      }
      on.message(text);
    },
    closed: () => { if (active) { clear(); on.closed(); } },
    });
    return { send: text => { if (active) connection.send(text); }, close: () => { clear(); connection.close(); } };
  } };
}
