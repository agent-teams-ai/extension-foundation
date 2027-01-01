import type { Ctx } from "@extension-foundation/core";
import { Action, Field, Text, useValue } from "@extension-foundation/core/ui/react";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { create, draft, pages, saveDraft, status, viewNeeds } from "./contract";
import { draftMemory } from "./draft-memory";
import { draftMatch, draftSave } from "./draft-save";

export type Context = Ctx<{ place: typeof pages; needs: typeof viewNeeds }>;
// One bounded browser-local cache belongs to this author's view module. Every
// remount still needs the fresh Host match before any retained edit is shown.
const edits = draftMemory();
export default function Desk({ ctx, draftSlot = "page" }: { readonly ctx: Context; readonly draftSlot?: string }) {
  const value = useValue(ctx.state(status));
  const source = useMemo(() => ctx.state(draft, { projectId: ctx.input.projectId }), [ctx]);
  const snapshot = useSyncExternalStore(source.watch, source.snapshot);
  const [edit, setEdit] = useState<{ readonly source: typeof source; readonly match: string | undefined; readonly text: string; readonly revision: number | undefined; readonly confirmed?: boolean }>();
  const [saveFailed, setSaveFailed] = useState(false);
  const slot = draftSlot + ":" + ctx.input.projectId;
  const match = draftMatch(snapshot);
  useEffect(() => {
    const restored = edits.restore(slot, snapshot.drafts);
    const revision = edits.revision(slot, match);
    setEdit(current => restored === undefined ? undefined : current?.source === source && current.match === match && current.revision === revision
      ? current : { source, match, text: restored, revision, confirmed: edits.confirmed(slot, revision) });
  }, [source, slot, snapshot.drafts, match]);
  useEffect(() => {
    if (edit?.source !== source || edit.confirmed !== true || edit.match !== match || match === undefined || snapshot.value.text !== edit.text) return;
    edits.forget(slot, edit.revision);
    setEdit(current => current?.source === source && current.revision === edit.revision ? undefined : current);
  }, [edit, source, slot, match, snapshot.value.text]);
  // Gate during render as well: a changed frame must not paint a retained edit
  // for one frame before the effect discards it.
  const text = edit?.source === source && edit.match === match && (match !== undefined || snapshot.drafts === undefined) ? edit.text : undefined;
  const save = draftSave(source.snapshot, match, text, next => ctx.call(saveDraft, { projectId: ctx.input.projectId, text: next }));
  return <section aria-label="Desk contribution"><Text>{value}</Text>
    {ctx.signal.aborted || match === undefined ? null : <Field type="long-text" label="Desk draft" value={text ?? snapshot.value.text} onChange={next => {
      if (ctx.signal.aborted || draftMatch(source.snapshot()) !== match) return;
      const revision = edits.remember(slot, match, next);
      setEdit({ source, match, text: next, revision });
    }} />}
    {match === undefined ? <Text>{snapshot.drafts === undefined ? "Waiting for authorized draft" : "Draft editing unavailable"}</Text> : null}
    <Action label="Save Desk draft" disabled={save.disabled} onPress={() => {
      setSaveFailed(false);
      const savedEdit = text === undefined ? undefined : edit;
      void save.press().then(saved => {
        if (!saved) { setSaveFailed(true); return; }
        if (savedEdit === undefined) return;
        edits.confirm(slot, savedEdit.revision);
        setEdit(current => current?.source === savedEdit.source && current.revision === savedEdit.revision ? { ...current, confirmed: true } : current);
      }, () => setSaveFailed(true));
    }} />
    {saveFailed ? <Text>Draft save was not confirmed. Check the current state before submitting again.</Text> : null}
    <Action label="Create Desk note" run={ctx.prepare(create, { projectId: ctx.input.projectId, title: "Desk note" })} />
  </section>;
}
