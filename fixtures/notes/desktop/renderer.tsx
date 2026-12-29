import { browserTheme, createPluginClient, formOf, inputOf, type PluginClient, type Transport, type ViewItem } from "@extension-foundation/host/client";
import { PluginHost } from "@extension-foundation/host/react";
import { useValue } from "@extension-foundation/core/ui/react";
import type { Json } from "@extension-foundation/core";
import type { ThemeSource } from "@extension-foundation/core/ui";
import { objectTypes } from "@notes/app-contract";
import { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import type { PageData } from "../src/page-data.ts";
import { applicationTransport } from "./application-transport.ts";
import { builtIn, menus, pages, panels, sections, widgets } from "./built-ins.ts";
import { standardComponents } from "./components.tsx";
import { CommandForm } from "./command-form.tsx";
import { MenuActions, ViewPlace } from "./places.tsx";
import { ImportantQuestion, QuestionActions } from "./questions.tsx";
import { PluginSettings } from "./settings.tsx";
import { PluginPermissions } from "./permissions.tsx";
import { matchesShortcut } from "./shortcuts.ts";
import { History, ReviewedInstall } from "./management.tsx";
import { ReviewedRemoval } from "./removal.tsx";
import { ReviewedRollback } from "./rollback.tsx";
import { installedPage, modulePolicy, type ModuleBridge, type ModulePolicy } from "./installed-page.ts";

declare global { interface Window { readonly notes: Transport; readonly notesModules: ModuleBridge } }
type Tab = "Notes" | "Plugins" | "Needs your decision" | "Settings" | "History";
type Notes = Extract<PageData, { readonly kind: "notes" | "notes-limited" }>;
type Notification = Extract<PageData, { readonly kind: "notification" }>;
const object = (value: Json): value is { readonly [name: string]: Json } => value !== null && typeof value === "object" && !Array.isArray(value);
function Palette({ client, run, close, choices }: { readonly client: PluginClient; readonly run: (item: ViewItem, input: Json) => void; readonly close: () => void; readonly choices?: readonly ViewItem[] }) {
  const current = useValue(client.commands);
  const commands = choices ?? current;
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { dialog.current?.showModal(); return () => { dialog.current?.close(); document.getElementById("command-palette")?.focus(); }; }, []);
  return <dialog ref={dialog} aria-label={choices === undefined ? "Command palette" : "Shortcut conflict"} onCancel={event => { event.preventDefault(); close(); }}><h2>{choices === undefined ? "Command palette" : "Choose a command for this shortcut"}</h2>
    {(commands ?? []).filter(item => !item.hidden).map(item => <button key={item.id} onClick={() => { close(); run(item, {}); }}>{typeof item.fields.title === "string" ? item.fields.title : item.id}</button>)}
    <button onClick={close}>Close palette</button></dialog>;
}
function Shell({ client, notes, notifications, report }: { readonly client: PluginClient; readonly notes: Notes | undefined; readonly notifications: readonly Notification[]; readonly report: (message: string) => void }) {
  const status = useValue(client.status);
  const plugins = useValue(client.plugins);
  const questions = useValue(client.questions);
  const commands = useValue(client.commands);
  const [tab, setTab] = useState<Tab>("Notes");
  const [selected, setSelected] = useState<string>();
  const [selectedProject, setSelectedProject] = useState("p1");
  const [palette, setPalette] = useState(false);
  const [shortcut, setShortcut] = useState<readonly ViewItem[]>();
  const [form, setForm] = useState<{ readonly item: ViewItem; readonly known: Json }>();
  const current = notes?.kind === "notes" ? notes.items.find(note => note.id === selected) : undefined;
  const projectId = current?.project ?? selectedProject;
  const input = useMemo(() => ({ projectId }), [projectId]);
  useEffect(() => { client.setOpen([{ type: objectTypes.project, id: [projectId] }, ...(current === undefined ? [] : [{ type: objectTypes.note, id: [current.id] }])]); }, [client, projectId, current?.id]);
  useEffect(() => { if (status !== "open") { setPalette(false); setShortcut(undefined); setForm(undefined); } }, [status]);
  const run = (item: ViewItem, context: Json): void => {
    const known = inputOf(item, context);
    const fields = item.form === undefined ? [] : formOf(item.form, known);
    if (fields === undefined || fields.length > 0) { setForm({ item, known }); return; }
    void client.run(item, known).catch(() => report("The command result was not confirmed. Check the current state and decisions before submitting another command."));
  };
  useEffect(() => {
    const key = (event: KeyboardEvent): void => {
      if (status !== "open" || event.repeat || event.defaultPrevented || document.querySelector("dialog[open]") !== null) return;
      if (matchesShortcut("mod+shift+p", event)) { event.preventDefault(); setPalette(true); return; }
      if (event.target instanceof Element && event.target.closest("input,textarea,select,[contenteditable]") !== null) return;
      const candidates = (commands ?? []).filter(item => !item.hidden && typeof item.fields.suggestKey === "string" && matchesShortcut(item.fields.suggestKey, event));
      if (candidates.length === 0) return;
      event.preventDefault();
      if (candidates.length === 1) run(candidates[0]!, {});
      else setShortcut(candidates);
    };
    window.addEventListener("keydown", key); return () => window.removeEventListener("keydown", key);
  }, [status, commands, client]);
  const important = questions?.items.find(question => question.importance === "important");
  return <><header><h1>Notes</h1><p role="status">Connection: {status ?? "connecting"}</p>
    <nav role="tablist" aria-label="Application">{(["Notes", "Plugins", "Needs your decision", "Settings", "History"] as const).map(name => <button key={name} role="tab" aria-selected={name === tab} onClick={() => setTab(name)}>{name}</button>)}</nav>
    <button id="command-palette" disabled={status !== "open"} onClick={() => setPalette(true)}>Command palette</button></header>
    {status !== "open" ? <main><p>Waiting for fresh authorization</p></main> : <main>
      {tab === "Notes" ? <><section aria-label="Note list"><h2>Note list</h2>{notes === undefined ? <p>Loading notes</p> : notes.kind === "notes-limited" ? <p role="alert">The note list exceeds this view's size limit.</p> : notes.items.length === 0 ? <p>No notes yet</p> : <ul>{notes.items.map(note => <li key={note.id}><button onClick={() => setSelected(note.id)}>{note.title}</button></li>)}</ul>}</section>
        {current === undefined ? <p>Select a note</p> : <article aria-label="Open note"><h2>{current.title}</h2><p>{current.text}</p></article>}
        <ViewPlace name="Desk pages" point={pages} input={input} /><ViewPlace name="Desk overview" point={widgets} input={input} />
        <ViewPlace name="Desk panel" point={panels} input={input} /><MenuActions client={client} place={menus.link(input).target} input={input} run={run} /></> : null}
      {tab === "Plugins" ? <section aria-label="Plugins"><h2>Plugins</h2>{plugins === undefined ? <p>Waiting for authorization</p> : plugins.length === 0 ? <p>No plugins installed</p> : <ul>{plugins.map(plugin => <li key={plugin.plugin} aria-label={plugin.plugin}>
        <span>{plugin.plugin} {plugin.version}: {plugin.status}</span><button onClick={() => { void (plugin.enabled ? client.do.disable({ plugin: plugin.plugin, revision: plugin.revision }) : client.do.enable({ plugin: plugin.plugin, revision: plugin.revision })).catch(() => report("The plugin changed or management permission was refused.")); }}>{plugin.enabled ? "Disable" : "Enable"}</button>
        <PluginPermissions client={client} plugin={plugin.plugin} report={report} />
      </li>)}</ul>}</section> : null}
      {tab === "Needs your decision" ? <section aria-label="Needs your decision"><h2>Needs your decision</h2>{questions === undefined ? <p>Waiting for authorization</p> : questions.items.length === 0 ? <p>No pending questions</p> : questions.items.map(question => <article key={question.id}><h3>{question.target}</h3><p>{question.caller.plugin}: {question.effect}</p><QuestionActions client={client} question={question} report={report} /></article>)}</section> : null}
      {tab === "Settings" ? <><ViewPlace name="Desk settings" point={sections} input={input} />{plugins?.map(plugin => <PluginSettings key={plugin.plugin} client={client} plugin={plugin.plugin} report={report} />)}</> : null}
      {tab === "History" ? <History client={client} /> : null}
      <section aria-label="Notifications"><h2>Notifications</h2>{notifications.map((notification, index) => <article key={index}><p>{notification.title}</p>{notification.open === undefined ? null : <button onClick={() => {
        const link = notification.open!;
        const target = [pages, widgets, panels, menus, sections].find(point => point.link({ projectId: "" }).target === link.target);
        if (target === undefined || !object(link.input) || typeof link.input.projectId !== "string") { report("This notification has no available destination."); return; }
        setSelected(undefined); setSelectedProject(link.input.projectId); setTab(target === sections ? "Settings" : "Notes");
        requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-place="${link.target}"]`)?.focus());
      }}>Open {notification.title}</button>}</article>)}</section>
    </main>}
    <ReviewedInstall client={client} active={status === "open"} visible={tab === "Plugins"} />
    <ReviewedRemoval client={client} active={status === "open"} visible={tab === "Plugins"} />
    <ReviewedRollback client={client} active={status === "open"} visible={tab === "Plugins"} />
    {status === "open" && palette ? <Palette client={client} run={run} close={() => setPalette(false)} /> : null}
    {status === "open" && shortcut !== undefined ? <Palette client={client} run={run} choices={shortcut} close={() => setShortcut(undefined)} /> : null}
    {status === "open" && form !== undefined ? <CommandForm client={client} item={form.item} known={form.known} report={report} close={() => { setForm(undefined); document.getElementById("command-palette")?.focus(); }} /> : null}
    {status === "open" && important !== undefined ? <ImportantQuestion key={important.id + ":" + important.revision} client={client} question={important} report={report} /> : null}
  </>;
}
function Application({ policy, page }: { readonly policy: ModulePolicy | undefined; readonly page: ReturnType<typeof installedPage> | undefined }) {
  const [notes, setNotes] = useState<Notes>();
  const [notifications, setNotifications] = useState<readonly Notification[]>([]);
  const [error, setError] = useState<string>();
  const [client] = useState(() => createPluginClient({ ...(policy === undefined ? {} : { assets: {
    budgetBytes: policy.clientBytes, maxTransfers: policy.clientTransfers, crypto: crypto.subtle,
  } }), transport: applicationTransport(window.notes, value => {
    if (value === undefined) { setNotes(undefined); setNotifications([]); }
    else if (value.kind === "notes" || value.kind === "notes-limited") setNotes(value);
    else if (value.kind === "unavailable") setError("Reconnect refused: cleanup is not settled. No replacement service was started.");
    else setNotifications(previous => [...previous.slice(-19), value]);
  }) }));
  const components = useMemo(() => standardComponents(client, setError), [client]);
  const [theme, setTheme] = useState<ThemeSource>();
  useEffect(() => {
    const owned = browserTheme(document, window);
    setTheme(owned.source);
    const close = () => owned.close();
    window.addEventListener("pagehide", close, { once: true });
    return () => { window.removeEventListener("pagehide", close); owned.close(); };
  }, []);
  useEffect(() => { const close = () => client.close(); window.addEventListener("pagehide", close, { once: true }); return () => { window.removeEventListener("pagehide", close); client.close(); }; }, [client]);
  if (theme === undefined) return null;
  return <PluginHost theme={theme} client={client} components={components} builtIn={builtIn} {...(page === undefined ? {} : { page })} failure={({ pluginTitle, repeat }) => <div role="alert">{pluginTitle} could not be displayed. <button onClick={repeat}>Repeat</button></div>}>
    {error === undefined ? null : <p role="alert">{error}</p>}<Shell client={client} notes={notes} notifications={notifications} report={setError} />
  </PluginHost>;
}
const container = document.getElementById("root");
if (container === null) throw new Error("notes-root-required");
const policy = modulePolicy(await window.notesModules.policy());
// This owner belongs to the document realm, not a remountable React component.
const page = policy === undefined ? undefined : installedPage(policy, window.notesModules, () => { console.error("notes-installed-view-failed"); });
createRoot(container).render(<Application policy={policy} page={page} />);
