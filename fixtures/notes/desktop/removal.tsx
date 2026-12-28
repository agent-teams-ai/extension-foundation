import type { OperationStatus, RemovalPreview } from "@extension-foundation/host";
import type { PluginClient } from "@extension-foundation/host/client";
import { useValue } from "@extension-foundation/core/ui/react";
import { useEffect, useRef, useState } from "react";

export function ReviewedRemoval({ client, active, visible }: { readonly client: PluginClient; readonly active: boolean; readonly visible: boolean }) {
  const plugins = useValue(client.plugins);
  const [target, setTarget] = useState("");
  const [preview, setPreview] = useState<RemovalPreview>();
  const [choice, setChoice] = useState<"keep" | "delete">("keep");
  const [operation, setOperation] = useState<{ readonly plugin: string; readonly operation: string }>();
  const [outcome, setOutcome] = useState<OperationStatus>();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const epoch = useRef(0);
  const flight = useRef(false);
  const unresolved = operation !== undefined && outcome?.status !== "removed" && outcome?.status !== "refused";
  useEffect(() => () => { epoch.current += 1; }, []);
  useEffect(() => { if (!active) { epoch.current += 1; flight.current = false; setPreview(undefined); setChoice("keep"); setTarget(""); setOutcome(undefined); setMessage(""); setBusy(false); } }, [active]);
  if (!active) return null;
  return <section hidden={!visible} aria-label="Remove plugin"><h2>Remove plugin</h2>
    <form onSubmit={event => {
      event.preventDefault(); if (flight.current || unresolved || target === "") return;
      const current = epoch.current; flight.current = true; setBusy(true); setPreview(undefined); setMessage("");
      void client.do.previewRemoval({ plugin: target }).then(value => { if (current === epoch.current) { setPreview(value); setChoice("keep"); flight.current = false; setBusy(false); } }, () => { if (current === epoch.current) { flight.current = false; setBusy(false); setMessage("Removal review was refused. Read the current plugin and management permission."); } });
    }}><label htmlFor="notes-removal-plugin">Plugin to remove</label><select id="notes-removal-plugin" value={target} disabled={busy || unresolved} onChange={event => { epoch.current += 1; setTarget(event.currentTarget.value); setPreview(undefined); setChoice("keep"); }}><option value="">Choose a plugin</option>{plugins?.map(plugin => <option key={plugin.plugin} value={plugin.plugin}>{plugin.plugin}</option>)}</select><button disabled={busy || unresolved || target === ""}>Review removal</button></form>
    {preview === undefined || plugins === undefined || !plugins.some(plugin => plugin.plugin === preview.plugin) ? null : <article aria-label="Removal preview"><h3>{preview.plugin} {preview.version}</h3><p>Review expires: {new Date(preview.expiresAt).toISOString()}</p>
      <p>Keep retains the current archive without an expiry. Delete explicitly requests removal of the reviewed current data and settings; unknown legacy data is preserved.</p>
      <p>Kept with Keep: {preview.keeps.join(", ")}. Always removed: {preview.alwaysRemoves.join(", ")}.</p>
      <ul>{preview.waits.map(item => <li key={item.plugin}>{item.plugin} waits: {item.because.reason}</li>)}</ul>
      {preview.choices.includes("keep") ? <label><input type="radio" name="removal-choice" checked={choice === "keep"} disabled={busy} onChange={() => setChoice("keep")} />Keep data and settings</label> : null}
      {preview.choices.includes("delete") ? <label><input type="radio" name="removal-choice" checked={choice === "delete"} disabled={busy} onChange={() => setChoice("delete")} />Delete current data and settings</label> : null}
      <button disabled={busy || !preview.choices.includes(choice)} onClick={() => {
        if (flight.current || !preview.choices.includes(choice)) return;
        const current = epoch.current; flight.current = true; setBusy(true); setMessage("");
        setOperation({ plugin: preview.plugin, operation: preview.operation }); setOutcome(undefined);
        void client.do.remove({ preview: preview.preview, choice }).then(value => { if (current === epoch.current) { setOutcome(value); setPreview(undefined); flight.current = false; setBusy(false); } }, () => { if (current === epoch.current) { setPreview(undefined); flight.current = false; setBusy(false); setMessage("Removal outcome is uncertain. Check the original operation; do not submit it again."); } });
      }}>{choice === "keep" ? "Remove and keep data" : "Remove and delete data"}</button>
    </article>}
    {operation === undefined ? null : <button disabled={busy} onClick={() => {
      if (flight.current) return; const current = epoch.current; flight.current = true; setBusy(true);
      void client.do.operation(operation).then(value => { if (current === epoch.current) { setOutcome(value); setMessage(""); flight.current = false; setBusy(false); } }, () => { if (current === epoch.current) { flight.current = false; setBusy(false); setOutcome(undefined); setMessage("Removal status is unavailable to this connection."); } });
    }}>Check removal status</button>}
    {outcome === undefined ? null : <p role="status">Removal: {outcome.status}{outcome.status === "removed" ? "; canonical removal recorded; physical and data cleanup are not established" : outcome.status === "pending" ? "; accepted, progress pending" : outcome.status === "refused" ? ": " + outcome.code : outcome.status === "unavailable" ? ": " + outcome.reason + "; original outcome remains uncertain" : ""}</p>}
    {message === "" ? null : <p role="alert">{message}</p>}
  </section>;
}
