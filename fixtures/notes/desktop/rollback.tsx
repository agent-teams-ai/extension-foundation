import type { OperationStatus, RollbackData, RollbackPreview } from "@extension-foundation/host";
import type { PluginClient } from "@extension-foundation/host/client";
import { useValue } from "@extension-foundation/core/ui/react";
import { useEffect, useRef, useState } from "react";

export function ReviewedRollback({ client, active, visible }: { readonly client: PluginClient; readonly active: boolean; readonly visible: boolean }) {
  const plugins = useValue(client.plugins);
  const [target, setTarget] = useState("");
  const [preview, setPreview] = useState<RollbackPreview>();
  const [data, setData] = useState<RollbackData>();
  const [operation, setOperation] = useState<{ readonly plugin: string; readonly operation: string }>();
  const [outcome, setOutcome] = useState<OperationStatus>();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const epoch = useRef(0), flight = useRef(false);
  const unresolved = operation !== undefined && outcome?.status !== "selected" && outcome?.status !== "refused";
  useEffect(() => () => { epoch.current += 1; }, []);
  useEffect(() => { if (!active) { epoch.current += 1; flight.current = false; setTarget(""); setPreview(undefined); setData(undefined); setOutcome(undefined); setMessage(""); setBusy(false); } }, [active]);
  if (!active) return null;
  return <section hidden={!visible} aria-label="Rollback plugin"><h2>Rollback plugin</h2>
    <form onSubmit={event => {
      event.preventDefault(); if (flight.current || unresolved || target === "") return;
      const current = epoch.current; flight.current = true; setBusy(true); setPreview(undefined); setData(undefined); setMessage("");
      void client.do.previewRollback({ plugin: target }).then(value => { if (current === epoch.current) { setPreview(value); flight.current = false; setBusy(false); } }, () => { if (current === epoch.current) { flight.current = false; setBusy(false); setMessage("Rollback review is unavailable. The previous artifact or data may not be retained, or management permission was refused."); } });
    }}><label htmlFor="notes-rollback-plugin">Plugin to roll back</label><select id="notes-rollback-plugin" value={target} disabled={busy || unresolved} onChange={event => { epoch.current += 1; setTarget(event.currentTarget.value); setPreview(undefined); setData(undefined); }}><option value="">Choose a plugin</option>{plugins?.map(plugin => <option key={plugin.plugin} value={plugin.plugin}>{plugin.plugin}</option>)}</select><button disabled={busy || unresolved || target === ""}>Review rollback</button></form>
    {preview === undefined || plugins === undefined || !plugins.some(plugin => plugin.plugin === preview.manifest.id) ? null : <article aria-label="Rollback preview"><h3>Rollback {preview.rollback.from} to {preview.rollback.to}</h3>
      <p>Retained artifact: {preview.digest}</p><p>Updated at: {new Date(preview.rollback.updatedAt).toISOString()}</p><p>Review expires: {new Date(preview.expiresAt).toISOString()}</p>
      <p>Rollback does not undo external effects. Keeping current edits may leave data the older version cannot use. Restoring before update discards later edits. Only the reviewed options are available.</p>
      <h4>Requested permissions</h4><ul>{preview.permissions.map((item, index) => <li key={index}>{item.kind}{"target" in item ? ": " + item.target : ""}</li>)}</ul>
      <p>Requests do not grant access or trust. Missing optional capabilities remain unavailable.</p>
      <ul>{preview.missing.map((item, index) => <li key={index}>{item.id}: {item.reason}{item.optional ? " (optional)" : ""}</li>)}</ul>
      <ul>{preview.problems.map((item, index) => <li key={index}>{item.code}</li>)}</ul>
      <ul>{preview.rollback.oneWay.map(item => <li key={item.state + ":" + item.name}>One-way step: {item.state}: {item.name}</li>)}</ul>
      <ul>{preview.rollback.drops.map(state => <li key={state}>State unavailable to the previous version: {state}</li>)}</ul>
      <ul>{preview.rollback.affected.map((item, index) => <li key={index}>{item.plugin}/{item.contribution}: {item.target} {item.reason}</li>)}</ul>
      <ul>{preview.grown.map(item => <li key={item.plugin}>Additional requests for {item.plugin}: {item.items.map(request => request.kind + ("target" in request ? ": " + request.target : "")).join(", ")}</li>)}</ul>
      <ul>{preview.waits.map(item => <li key={item.plugin}>{item.plugin} waits: {item.because.reason}</li>)}</ul>
      {preview.choices.includes("keep") ? <label><input type="radio" name="rollback-data" checked={data === "keep"} disabled={busy} onChange={() => setData("keep")} />Keep current edits</label> : null}
      {preview.choices.includes("before-update") ? <label><input type="radio" name="rollback-data" checked={data === "before-update"} disabled={busy} onChange={() => setData("before-update")} />Restore before update</label> : null}
      <button disabled={busy || data === undefined || !preview.choices.includes(data) || preview.problems.length > 0 || preview.missing.some(item => !item.optional)} onClick={() => {
        if (flight.current || data === undefined || !preview.choices.includes(data)) return;
        const current = epoch.current; flight.current = true; setBusy(true); setMessage("");
        setOperation({ plugin: preview.manifest.id, operation: preview.operation }); setOutcome(undefined);
        void client.do.rollback({ preview: preview.preview, data }).then(value => { if (current === epoch.current) { setOutcome(value); setPreview(undefined); flight.current = false; setBusy(false); } }, () => { if (current === epoch.current) { setPreview(undefined); flight.current = false; setBusy(false); setMessage("Rollback outcome is uncertain. Check the original operation; do not submit it again."); } });
      }}>Confirm rollback</button>
    </article>}
    {operation === undefined ? null : <button disabled={busy} onClick={() => {
      if (flight.current) return; const current = epoch.current; flight.current = true; setBusy(true);
      void client.do.operation(operation).then(value => { if (current === epoch.current) { setOutcome(value); setMessage(""); flight.current = false; setBusy(false); } }, () => { if (current === epoch.current) { setOutcome(undefined); flight.current = false; setBusy(false); setMessage("Rollback status is unavailable to this connection."); } });
    }}>Check rollback status</button>}
    {outcome === undefined ? null : <p role="status">Rollback: {outcome.status}{outcome.status === "selected" ? "; adoption: " + outcome.adoption + "; cleanup: " + outcome.cleanup : outcome.status === "pending" ? "; accepted, progress pending" : outcome.status === "refused" ? ": " + outcome.code : outcome.status === "unavailable" ? ": " + outcome.reason + "; original outcome remains uncertain" : ""}</p>}
    {message === "" ? null : <p role="alert">{message}</p>}
  </section>;
}
