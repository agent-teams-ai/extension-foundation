import { Place, usePluginClient, type ShownItem, type PlacePoint } from "@extension-foundation/host/react";
import { useValue } from "@extension-foundation/core/ui/react";
import type { PluginClient, ViewItem } from "@extension-foundation/host/client";
import type { Json } from "@extension-foundation/core";
import { useEffect, useRef, useState } from "react";

function visibleCount(): number { return window.matchMedia("(max-width: 500px)").matches ? 3 : 6; }
function Views({ items }: { readonly items: readonly ShownItem[] }) {
  const [limit, setLimit] = useState(visibleCount);
  const [expanded, setExpanded] = useState(false);
  const region = useRef<HTMLDivElement>(null);
  useEffect(() => { const query = window.matchMedia("(max-width: 500px)"); const changed = () => setLimit(visibleCount()); query.addEventListener("change", changed); return () => query.removeEventListener("change", changed); }, []);
  return <div ref={region}>{items.slice(0, expanded ? undefined : limit).map(item => <article key={item.id} data-contribution tabIndex={-1} aria-label={item.title}>{item.element}</article>)}
    {!expanded && items.length > limit ? <button onClick={() => { setExpanded(true); requestAnimationFrame(() => region.current?.querySelectorAll<HTMLElement>("[data-contribution]")[limit]?.focus()); }}>More</button> : null}</div>;
}
export function ViewPlace<I>({ name, point, input }: { readonly name: string; readonly point: PlacePoint<I>; readonly input: NoInfer<I> }) {
  const client = usePluginClient();
  const link = point.link(input);
  if (link === null || typeof link !== "object" || !("target" in link) || typeof link.target !== "string") throw new Error("notes-place-target-required");
  return <section aria-label={name} data-place={link.target} tabIndex={-1}><h2>{name}</h2><PlaceLayout client={client} place={link.target} /><Place point={point} input={input}>{items => items.length === 0 ? <p>No contributions</p> : <Views items={items} />}</Place></section>;
}
export function MenuActions({ client, place, input, run }: { readonly client: PluginClient; readonly place: string; readonly input: Json; readonly run: (item: ViewItem, known: Json) => void }) {
  const items = useValue(client.place(place));
  const [expanded, setExpanded] = useState(false);
  const region = useRef<HTMLElement>(null);
  const shown = (items ?? []).filter(item => !item.hidden);
  return <section ref={region} aria-label="Note menu" data-place={place} tabIndex={-1}><h2>Note menu</h2><PlaceLayout client={client} place={place} />{shown.slice(0, expanded ? undefined : 3).map(item => <button key={item.id} data-menu-action onClick={() => run(item, input)}>{typeof item.fields.title === "string" ? item.fields.title : item.id}</button>)}
    {!expanded && shown.length > 3 ? <button onClick={() => { setExpanded(true); requestAnimationFrame(() => region.current?.querySelectorAll<HTMLElement>("[data-menu-action]")[3]?.focus()); }}>More</button> : null}</section>;
}

function PlaceLayout({ client, place }: { readonly client: PluginClient; readonly place: string }) {
  const items = useValue(client.place(place));
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const arrange = (item: ViewItem, move: boolean): void => {
    const rows = items ?? [];
    const order = rows.map(row => row.id);
    const index = order.indexOf(item.id);
    if (move && index > 0) [order[index - 1], order[index]] = [order[index]!, order[index - 1]!];
    const hidden = rows.filter(row => move ? row.hidden : row.id === item.id ? !row.hidden : row.hidden).map(row => row.id);
    setBusy(true); setFailed(false);
    void client.do.arrange({ place, hidden, order }).then(() => setBusy(false), () => { setBusy(false); setFailed(true); });
  };
  return <details><summary>Arrange this place</summary>{(items ?? []).map((item, index) => {
    const title = typeof item.fields.title === "string" ? item.fields.title : item.id;
    return <div key={item.id}><button disabled={busy} onClick={() => arrange(item, false)}>{item.hidden ? "Show " : "Hide "}{title}</button><button disabled={busy || index === 0} onClick={() => arrange(item, true)}>Move {title} earlier</button></div>;
  })}{failed ? <p role="alert">Layout changed or permission was refused. Read the current place before trying again.</p> : null}</details>;
}
