import { formOf, formValue, type PluginClient, type SettingsPart } from "@extension-foundation/host/client";
import { useValue } from "@extension-foundation/core/ui/react";
import type { Json } from "@extension-foundation/core";
import { useState } from "react";
import { InputField } from "./command-form.tsx";
const object = (value: Json): value is { readonly [name: string]: Json } => value !== null && typeof value === "object" && !Array.isArray(value);

export function PluginSettings({ client, plugin, report }: { readonly client: PluginClient; readonly plugin: string; readonly report: (message: string) => void }) {
  const [owner, setOwner] = useState<"person" | "everyone">("person");
  const review = useValue(client.settings(plugin, owner));
  return <section aria-label={plugin + " settings"}><h3>Settings for {plugin}</h3>
    <label>Settings owner<select value={owner} onChange={event => setOwner(event.currentTarget.value === "everyone" ? "everyone" : "person")}><option value="person">My settings</option><option value="everyone">Shared settings</option></select></label>
    {review === undefined ? <p>Waiting for authorized settings</p> : <SettingsEditor key={JSON.stringify([plugin, owner, review.expected, review.fields, review.origins])} client={client} plugin={plugin} owner={owner} review={review} report={report} />}
  </section>;
}

function SettingsEditor({ client, plugin, owner, review, report }: { readonly client: PluginClient; readonly plugin: string; readonly owner: "person" | "everyone"; readonly review: SettingsPart; readonly report: (message: string) => void }) {
  const [values, setValues] = useState<Readonly<Record<string, unknown>>>(review.values);
  const [secrets, setSecrets] = useState<Readonly<Record<string, string>>>({});
  const [deleted, setDeleted] = useState<Readonly<Record<string, boolean>>>({});
  const [busy, setBusy] = useState(false);
  const fields = review.fields.filter(field => field.for === owner);
  const ordinary = fields.filter(field => field.kind === "value");
  const form = formOf({ type: "object", properties: Object.fromEntries(ordinary.map(field => [field.name, { ...field.schema, title: field.title }])), required: ordinary.map(field => field.name) });
  return form === undefined ? <p>These settings need a supported custom form.</p> : <form onSubmit={event => {
      event.preventDefault(); const checked = formValue(form, values);
      if (!checked.ok || !object(checked.value)) { report("Check the settings fields."); return; }
      const changed: { [name: string]: Json } = { ...checked.value };
      const shown: { [name: string]: readonly string[] } = {};
      for (const field of fields) if (field.kind === "secret") {
        if (deleted[field.name]) changed[field.name] = null;
        else if (secrets[field.name]) { changed[field.name] = secrets[field.name]!; shown[field.name] = review.origins[field.name] ?? []; }
      }
      setBusy(true);
      void client.do.saveSettings({ plugin, edit: { expected: review.expected, values: changed, shown } }).then(() => {
        setSecrets({}); setDeleted({}); setBusy(false);
      }, () => { setSecrets({}); setDeleted({}); setBusy(false); report("Settings changed or permission was refused. Review the current values and destinations again."); });
    }}>
      {form.map(field => <InputField key={field.name} field={field} value={values[field.name]} change={value => setValues(previous => ({ ...previous, [field.name]: value }))} />)}
      {fields.filter(field => field.kind === "secret").map(field => <fieldset key={field.name}><legend>{field.title}</legend>
        <p>Approved destinations: {(review.origins[field.name] ?? []).join(", ") || "None"}</p>
        <label>{field.title}<input type="password" autoComplete="off" value={secrets[field.name] ?? ""} onChange={event => setSecrets(previous => ({ ...previous, [field.name]: event.currentTarget.value }))} /></label>
        <label>Delete {field.title}<input type="checkbox" checked={deleted[field.name] === true} onChange={event => setDeleted(previous => ({ ...previous, [field.name]: event.currentTarget.checked }))} /></label>
      </fieldset>)}
      <button type="submit" disabled={busy}>Save {owner === "person" ? "my" : "shared"} settings</button>
    </form>;
}
