import { formOf, formValue, type FormField, type PluginClient, type ViewItem } from "@extension-foundation/host/client";
import type { Json } from "@extension-foundation/core";
import { useEffect, useRef, useState } from "react";
const object = (value: Json): value is { readonly [name: string]: Json } => value !== null && typeof value === "object" && !Array.isArray(value);

export function InputField({ field, value, change }: { readonly field: FormField; readonly value: unknown; readonly change: (value: unknown) => void }) {
  if (field.kind === "boolean") return <label>{field.title}<input type="checkbox" checked={value === true} onChange={event => change(event.currentTarget.checked)} /></label>;
  if (field.kind === "choice") return <label>{field.title}<select value={typeof value === "string" ? value : ""} onChange={event => change(event.currentTarget.value)}><option value="">Choose</option>{field.choices?.map(choice => <option key={String(choice)} value={String(choice)}>{String(choice)}</option>)}</select></label>;
  const string = typeof value === "string" || typeof value === "number" ? String(value) : "";
  if (field.kind === "long-text") return <label>{field.title}<textarea value={string} required={field.required} onChange={event => change(event.currentTarget.value)} /></label>;
  return <label>{field.title}<input value={string} type={field.kind === "date" ? "date" : field.kind === "number" || field.kind === "integer" ? "number" : "text"} required={field.required} onChange={event => change(event.currentTarget.value)} /></label>;
}
export function CommandForm({ client, item, known, close, report }: { readonly client: PluginClient; readonly item: ViewItem; readonly known: Json; readonly close: () => void; readonly report: (message: string) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [values, setValues] = useState<Readonly<Record<string, unknown>>>({});
  const [busy, setBusy] = useState(false);
  const [invalid, setInvalid] = useState(false);
  const fields = item.form === undefined ? [] : formOf(item.form, known);
  const title = typeof item.fields.title === "string" ? item.fields.title : item.id;
  useEffect(() => {
    const before = document.activeElement;
    dialog.current?.showModal();
    return () => { dialog.current?.close(); if (before instanceof HTMLElement && before.isConnected) before.focus(); };
  }, []);
  return <dialog ref={dialog} aria-label={title} onCancel={event => { event.preventDefault(); close(); }}>
    <h2>{title}</h2>{fields === undefined ? <p>This command is not usable here: unsupported input.</p> : <form onSubmit={event => {
      event.preventDefault(); const submitted = Object.fromEntries(fields.map(field => [field.name, values[field.name] ?? (field.kind === "boolean" ? false : undefined)]));
      const checked = formValue(fields, submitted);
      if (!checked.ok) { setInvalid(true); return; }
      const base = object(known) ? known : {};
      const added = object(checked.value) ? checked.value : {};
      setBusy(true);
      void client.run(item, { ...base, ...added }).then(close, () => { setBusy(false); report("The command result was not confirmed. Check the current state and decisions before submitting another command."); });
    }}>
      {fields.map(field => <InputField key={field.name} field={field} value={values[field.name]} change={value => setValues(previous => ({ ...previous, [field.name]: value }))} />)}
      {invalid ? <p role="alert">Check the required fields.</p> : null}<button type="submit" disabled={busy}>Run {title}</button>
    </form>}<button onClick={close}>Cancel</button>
  </dialog>;
}
