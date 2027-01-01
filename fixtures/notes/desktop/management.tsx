import type { InstallPreview, OperationStatus } from "@extension-foundation/host";
import type { PluginClient } from "@extension-foundation/host/client";
import { useEffect, useRef, useState } from "react";
import { historyReader, type HistoryView } from "./history-reader.ts";

export function ReviewedInstall({ client, active, visible }: { readonly client: PluginClient; readonly active: boolean; readonly visible: boolean }) {
  const [source, setSource] = useState("");
  const [preview, setPreview] = useState<InstallPreview>();
  const [operation, setOperation] = useState<{ readonly plugin: string; readonly operation: string; readonly action: "install" | "update"; readonly digest: string; readonly offers: readonly { readonly target: string; readonly contribution: string }[] }>();
  const [choices, setChoices] = useState<readonly Awaited<ReturnType<PluginClient["do"]["inspectChoice"]>>[]>();
  const [outcome, setOutcome] = useState<OperationStatus>();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [scope, setScope] = useState(client);
  const epoch = useRef(0);
  const choiceFlight = useRef(false);
  const unresolved = operation !== undefined && outcome?.status !== "selected" && outcome?.status !== "refused" && outcome?.status !== "removed";
  useEffect(() => () => { epoch.current += 1; }, []);
  // A different client may represent another actor or area. Hide the old scope
  // immediately and discard its operation before showing the replacement.
  useEffect(() => {
    epoch.current += 1; choiceFlight.current = false;
    setSource(""); setPreview(undefined); setOperation(undefined); setChoices(undefined); setOutcome(undefined); setBusy(false); setMessage(""); setScope(client);
  }, [client]);
  // Keep only the original operation identity across reconnects in this client scope.
  // A review and its results belong to the lost connection and must be acquired again.
  useEffect(() => { if (!active) { epoch.current += 1; choiceFlight.current = false; setSource(""); setPreview(undefined); setChoices(undefined); setOutcome(undefined); setBusy(false); setMessage(""); } }, [active]);
  if (!active || scope !== client) return null;
  return <section hidden={!visible} aria-label="Install plugin"><h2>Install plugin</h2>
    <form onSubmit={event => {
      event.preventDefault(); if (!active || busy || unresolved) return;
      const current = epoch.current; setBusy(true); setPreview(undefined); setChoices(undefined);
      void client.do.preview({ source }).then(value => { if (current === epoch.current) { setPreview(value); setMessage(""); setBusy(false); } }, () => { if (current === epoch.current) { setMessage("Preview was refused. Check the package source and current management permission."); setBusy(false); } });
    }}><label>Package file source<input value={source} required disabled={busy} onChange={event => { epoch.current += 1; setSource(event.currentTarget.value); setPreview(undefined); setChoices(undefined); setBusy(false); }} /></label><button disabled={busy || unresolved}>Preview package</button></form>
    {preview === undefined ? null : <article aria-label="Installation preview"><h3>{preview.manifest.id} {preview.manifest.version}</h3><p>Digest: {preview.digest}</p><p>Review expires: {new Date(preview.expiresAt).toISOString()}</p>
      <h4>Requested permissions</h4><ul>{preview.permissions.map((item, index) => <li key={index}>{item.kind}{"target" in item ? ": " + item.target : ""}</li>)}</ul>
      <p>These are requests, not grants or trust. Optional missing capabilities remain unavailable.</p>
      <ul>{preview.missing.map((item, index) => <li key={index}>{item.id}: {item.reason}{item.optional ? " (optional)" : ""}</li>)}</ul>
      <ul>{preview.problems.map((item, index) => <li key={index}>{item.code}</li>)}</ul>
      <ul>{preview.grown.map(item => <li key={item.plugin}>Additional requests for {item.plugin}: {item.items.map(request => request.kind + ("target" in request ? ": " + request.target : "")).join(", ")}</li>)}</ul>
      <ul>{preview.waits.map(item => <li key={item.plugin}>{item.plugin} waits: {item.because.reason}</li>)}</ul>
      {preview.reuse === undefined ? null : <section aria-label="Reuse kept data"><h4>Reuse kept version {preview.reuse.version}</h4>
        <p>Removed at: {new Date(preview.reuse.removedAt).toISOString()}</p>
        <p>Kept data expires: {preview.reuse.expiresAt === undefined ? "No expiry" : new Date(preview.reuse.expiresAt).toISOString()}</p>
        <p>Transfers: {preview.reuse.transfers.join(", ")}. Clears: {preview.reuse.clears.join(", ")}.</p>
        <p>Reusing copies reviewed ordinary data and settings into a new installation and retires the old settings namespace. The previous data set is retained; rollback availability is checked separately. Secrets and grants are not reused; access must be granted again.</p>
        <p>Reuse data set: {preview.reuse.data.set}</p>
        <ul>{preview.reuse.data.steps.map(step => <li key={step.state + ":" + step.name}>{step.state}: {step.name}{step.oneWay ? " (one way)" : ""}</li>)}</ul>
        <ul>{preview.reuse.data.drops.map(state => <li key={state}>Dropped state: {state}</li>)}</ul>
        <ul>{preview.reuse.data.problems.map((problem, index) => <li key={index}>{problem.state}: {problem.code}</li>)}</ul>
      </section>}
      {preview.update === undefined ? null : <section aria-label="Update review"><h4>Update from {preview.update.from}</h4>
        {preview.update.downgrade ? <p>This selects an older version.</p> : null}
        <p>Data set: {preview.update.data.set}</p>
        <ul>{preview.update.data.steps.map(step => <li key={step.state + ":" + step.name}>{step.state}: {step.name}{step.oneWay ? " (one way)" : ""}</li>)}</ul>
        <ul>{preview.update.data.drops.map(state => <li key={state}>Dropped state: {state}</li>)}</ul>
        <ul>{preview.update.data.problems.map((problem, index) => <li key={index}>{problem.state}: {problem.code}</li>)}</ul>
        <ul>{preview.update.affected.map((item, index) => <li key={index}>{item.plugin}/{item.contribution}: {item.target} {item.reason}</li>)}</ul>
        <ul>{preview.update.grown.map(item => <li key={item.plugin}>Additional update requests for {item.plugin}: {item.items.map(request => request.kind + ("target" in request ? ": " + request.target : "")).join(", ")}</li>)}</ul>
        <ul>{preview.update.waits.map(item => <li key={item.plugin}>{item.plugin} waits after update: {item.because.reason}</li>)}</ul>
      </section>}
      {preview.problems.length || preview.missing.some(item => !item.optional) ? <p>Requirements must be resolved before installation.</p> : null}
      {preview.choices.map(choice => <button key={choice} disabled={busy || preview.problems.length > 0 || preview.missing.some(item => !item.optional) || (choice === "update" && (preview.update === undefined || preview.update.data.problems.length > 0)) || (choice === "reuse" && (preview.reuse === undefined || preview.reuse.data.problems.length > 0))} onClick={() => {
        if (!active || busy) return;
        const current = epoch.current;
        // Retain the original operation before submission, including a lost first reply.
        setOperation({ plugin: preview.manifest.id, operation: preview.operation, action: choice === "update" ? "update" : "install", digest: preview.digest, offers: preview.manifest.contributes.filter(item => item.action === "replace").map(item => ({ target: item.target, contribution: item.id })) }); setOutcome(undefined); setBusy(true);
        const submitted = choice === "update" ? client.do.update({ preview: preview.preview }) : client.do.install({ preview: preview.preview, choice });
        void submitted.then(value => { if (current === epoch.current) { setOutcome(value); setMessage(""); setPreview(undefined); setBusy(false); } }, () => { if (current === epoch.current) { setPreview(undefined); setBusy(false); setMessage("Change outcome is uncertain. Check the original operation before starting another change."); } });
      }}>{choice === "update" ? "Update plugin" : choice === "reuse" ? "Reuse kept data" : "Install " + choice}</button>)}
    </article>}
    {operation === undefined ? null : <button disabled={busy} onClick={() => { const current = epoch.current; setBusy(true); void client.do.operation({ plugin: operation.plugin, operation: operation.operation }).then(value => { if (current === epoch.current) { setOutcome(value); setMessage(""); setBusy(false); } }, () => { if (current === epoch.current) { setBusy(false); setMessage("Operation status was refused or is unavailable to this connection."); } }); }}>{operation.action === "update" ? "Check update status" : "Check installation status"}</button>}
    {outcome === undefined ? null : <p role="status">{operation?.action === "update" ? "Update" : "Installation"}: {outcome.status}{outcome.status === "selected" ? "; adoption: " + outcome.adoption + "; cleanup: " + outcome.cleanup : outcome.status === "pending" ? "; accepted, progress pending" : outcome.status === "refused" ? ": " + outcome.code : outcome.status === "unavailable" ? ": " + outcome.reason + "; original outcome remains uncertain" : ""}</p>}
    {outcome?.status !== "selected" || operation === undefined || operation.offers.length === 0 ? null : <section aria-label="Replacement choices"><h3>Replacement choices</h3>
      <button disabled={busy} onClick={() => {
        if (choiceFlight.current) return;
        const current = epoch.current; choiceFlight.current = true; setBusy(true); setChoices(undefined); setMessage("");
        void Promise.all(operation.offers.map(async offer => {
          const review = await client.do.inspectChoice({ target: offer.target, contribution: offer.contribution });
          if (review.target !== offer.target || review.contribution !== offer.contribution ||
            !review.choices.includes("use") || !review.choices.includes("restore") ||
            !review.sources.some(source => source.plugin === operation.plugin && source.digest === operation.digest)) {
            throw new Error("replacement review changed");
          }
          return review;
        })).then(value => { if (current === epoch.current) { setChoices(value); choiceFlight.current = false; setBusy(false); } }, () => {
          if (current === epoch.current) { setMessage("Replacement review is unavailable. Check the current plugin and try again."); choiceFlight.current = false; setBusy(false); }
        });
      }}>Review replacement choices</button>
      {choices?.map(review => <article key={review.target + ":" + review.contribution} aria-label="Reviewed replacement">
        <p>Target: {review.target}. Available: {review.contribution}. Current choice: {review.selected ?? "default"}.</p>
        <ul>{review.sources.map(source => <li key={source.plugin}>{source.plugin}: {source.digest}</li>)}</ul>
        {[{ label: "Use " + review.contribution, choice: "use" as const }, { label: "Restore default", choice: "restore" as const }].map(({ label, choice }) =>
          <button key={label} disabled={busy} onClick={() => {
            if (choiceFlight.current) return;
            const current = epoch.current; choiceFlight.current = true; setBusy(true); setMessage("");
            void client.do.chooseReviewed({ preview: review.preview, choice }).then(result => { if (current === epoch.current) {
              setChoices(undefined); setMessage(result.conflicts.some(conflict => conflict.target === review.target) ? "Choice saved; a conflict remains." : "Choice saved."); choiceFlight.current = false; setBusy(false);
            } }, () => { if (current === epoch.current) { setChoices(undefined); setMessage("Choice was not confirmed. Review the current selection before trying again."); choiceFlight.current = false; setBusy(false); } });
          }}>{label}</button>)}
      </article>)}
    </section>}
    {message === "" ? null : <p role="alert">{message}</p>}
  </section>;
}

export function History({ client }: { readonly client: PluginClient }) {
  const [{ page, error, busy }, display] = useState<HistoryView>({ page: undefined, error: false, busy: false });
  const [reader] = useState(() => historyReader(request => client.do.history(request), display));
  useEffect(() => () => reader.close(), [reader]);
  const read = (older: boolean): void => { void reader.load(older); };
  return <section aria-label="History"><h2>History</h2><button disabled={busy} onClick={() => read(false)}>Refresh history</button>
    {error ? <p role="alert">History is unavailable to this connection.</p> : null}
    {page === undefined ? <p>Refresh to read authorized history.</p> : <><ul>{page.activities.map(item => <li key={item.started.activity}>{item.started.target}: {item.result}</li>)}</ul>{page.partial ? <p>Some history is unavailable.</p> : null}{page.next === undefined ? null : <button disabled={busy} onClick={() => read(true)}>Older history</button>}</>}
  </section>;
}
